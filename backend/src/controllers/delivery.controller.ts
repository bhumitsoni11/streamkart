import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { Order } from '../models/Order';
import { OrderEntitlement } from '../models/OrderEntitlement';
import {
  activateEntitlementsForOrder,
  getEffectiveEntitlementStatus,
} from '../services/entitlement.service';
import {
  generatePresignedDownloadUrl,
  getFileMetadata,
  R2StorageError,
} from '../services/r2.service';
import { decryptLicenseKey } from '../utils/crypto';
import { FileValidationError, validateSafeExternalUrl } from '../utils/fileValidation';
import { isPaidPaymentStatus, PricingError } from '../utils/pricing';
import { sendError, sendPaginated, sendSuccess } from '../utils/response';

const resolveAuthorizedOrderAssets = async (order: any, entitlement: any | null) => {
  const assetIds: mongoose.Types.ObjectId[] = [];
  if (entitlement && Array.isArray(entitlement.assets)) {
    assetIds.push(...entitlement.assets);
  }
  if (Array.isArray(order.deliveryAssets)) {
    assetIds.push(...order.deliveryAssets);
  }

  const uniqueIds = Array.from(new Set(assetIds.map((id) => id.toString()))).map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  if (uniqueIds.length > 0) {
    return DigitalAsset.find({ _id: { $in: uniqueIds }, isActive: true }).lean();
  }

  // Fallback for active product/bundle assets matching the purchased option when entitlement.assets is empty
  if (entitlement && order.product) {
    return DigitalAsset.find({
      product: order.product,
      isActive: true,
      $or: [
        { purchaseOptionDuration: entitlement.purchaseOption },
        { purchaseOptionDuration: null },
        { purchaseOptionDuration: { $exists: false } },
      ],
    }).lean();
  }

  return [];
};

// GET /api/orders/:id/assets — list buyer's deliverable metadata (never exposes privateObjectKey)
export const getOrderDeliverableAssets = async (req: AuthRequest, res: Response) => {
  try {
    const orderId = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return sendError(res, 'Invalid order ID.', 400);
    }

    const order = await Order.findById(orderId).lean();
    if (!order) return sendError(res, 'Order not found.', 404);

    const isOwner = order.user.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return sendError(res, 'Not authorized to access this order.', 403);
    }

    if (!isPaidPaymentStatus(order.paymentStatus) || order.orderStatus === 'cancelled') {
      return sendError(res, 'Digital assets are locked until payment is verified.', 403);
    }

    const entitlements = order.product
      ? await OrderEntitlement.find({ order: order._id, product: order.product }).lean()
      : await OrderEntitlement.find({ order: order._id }).lean();

    const entitlement = entitlements[0] || null;
    const combinedEntitlement =
      entitlements.length > 1
        ? { ...entitlement, assets: entitlements.flatMap((e) => e.assets || []) }
        : entitlement;

    const assets = await resolveAuthorizedOrderAssets(order, combinedEntitlement);

    return sendSuccess(res, {
      entitlement: entitlement
        ? {
            _id: entitlement._id,
            status: entitlement.status,
            purchaseOption: entitlement.purchaseOption,
            deliveryType: entitlement.deliveryType,
            startsAt: entitlement.startsAt,
            expiresAt: entitlement.expiresAt,
            maxDownloads: entitlement.maxDownloads,
            downloadsUsed: entitlement.downloadsUsed,
          }
        : null,
      assets,
    });
  } catch (error: any) {
    return sendError(res, error.message || 'Failed to retrieve order assets.', 500);
  }
};

// GET /api/orders/:id/download or /api/orders/:id/download/:assetId
export const downloadOrderAsset = async (req: AuthRequest, res: Response) => {
  let incrementedEntitlementId: mongoose.Types.ObjectId | null = null;
  try {
    const orderId = String(req.params.id || '');
    const requestedAssetId = req.params.assetId ? String(req.params.assetId) : undefined;

    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return sendError(res, 'Invalid order ID.', 400);
    }
    if (requestedAssetId && !mongoose.Types.ObjectId.isValid(requestedAssetId)) {
      return sendError(res, 'Invalid asset ID.', 400);
    }

    const order = await Order.findById(orderId).lean();
    if (!order) return sendError(res, 'Order not found.', 404);

    // 1. Verify customer ownership (or admin)
    const isOwner = order.user.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return sendError(res, 'Not authorized to download assets for this order.', 403);
    }

    // 2. Confirm verified payment & active order status
    if (!isPaidPaymentStatus(order.paymentStatus) || order.orderStatus === 'cancelled') {
      return sendError(res, 'Order payment is not verified. Download access denied.', 403);
    }

    // 3. Verify entitlement (supports single product, D2C bundle, and multi-item orders)
    let entitlement = order.product
      ? await OrderEntitlement.findOne({ order: order._id, product: order.product }).lean()
      : null;

    if (!entitlement && !order.product) {
      const orderEntitlements = await OrderEntitlement.find({ order: order._id }).lean();
      if (orderEntitlements.length > 0) {
        entitlement =
          orderEntitlements.find((e) =>
            requestedAssetId
              ? Array.isArray(e.assets) && e.assets.some((id) => id.toString() === requestedAssetId)
              : e.status === 'active'
          ) || orderEntitlements[0];
      }
    }

    const hasDeliveryAssets = Array.isArray(order.deliveryAssets) && order.deliveryAssets.length > 0;

    if (!entitlement && !hasDeliveryAssets) {
      return sendError(res, 'No active entitlement found for this order.', 403);
    }

    if (entitlement) {
      if (entitlement.status !== 'active') {
        return sendError(res, `Entitlement is ${entitlement.status}. Download denied.`, 403);
      }
      if (entitlement.expiresAt && new Date() > new Date(entitlement.expiresAt)) {
        return sendError(res, 'Your access window for this purchase has expired.', 403);
      }
    }

    // 4. Resolve authorized DigitalAsset for this order/entitlement
    const authorizedAssets = await resolveAuthorizedOrderAssets(order, entitlement);
    if (authorizedAssets.length === 0) {
      return sendError(res, 'No downloadable digital assets found for this order.', 404);
    }

    const matchedPublicAsset = requestedAssetId
      ? authorizedAssets.find((a) => a._id.toString() === requestedAssetId)
      : authorizedAssets[0];

    if (!matchedPublicAsset) {
      return sendError(res, 'Requested asset does not belong to this order.', 403);
    }

    const assetWithKey = await DigitalAsset.findById(matchedPublicAsset._id)
      .select('+privateObjectKey')
      .lean();

    if (!assetWithKey || !assetWithKey.isActive || !assetWithKey.privateObjectKey) {
      return sendError(res, 'Digital asset file is unavailable.', 404);
    }

    // 5. Verify object exists in Cloudflare R2 before counting a download
    const r2Meta = await getFileMetadata(assetWithKey.privateObjectKey);
    if (!r2Meta) {
      return sendError(res, 'Digital asset file is missing from storage.', 404);
    }

    // 6. Enforce maxDownloads atomically if configured
    let updatedDownloadsUsed = entitlement?.downloadsUsed ?? 0;
    if (entitlement && entitlement.maxDownloads !== null && entitlement.maxDownloads !== undefined) {
      const updatedEnt = await OrderEntitlement.findOneAndUpdate(
        {
          _id: entitlement._id,
          status: 'active',
          $expr: { $lt: ['$downloadsUsed', '$maxDownloads'] },
        },
        { $inc: { downloadsUsed: 1 } },
        { new: true }
      );
      if (!updatedEnt) {
        return sendError(res, 'Maximum download limit reached for this purchase.', 403);
      }
      incrementedEntitlementId = updatedEnt._id;
      updatedDownloadsUsed = updatedEnt.downloadsUsed;
    }

    // 7. Generate short-lived presigned download URL (never expose permanent private URL or key)
    const { downloadUrl, expiresIn } = await generatePresignedDownloadUrl({
      objectKey: assetWithKey.privateObjectKey,
      downloadFilename: assetWithKey.originalFilename || 'streamkart-asset',
      expiresInSeconds: 120,
      verifyExists: false,
    });

    return sendSuccess(res, {
      downloadUrl,
      expiresIn,
      filename: assetWithKey.originalFilename,
      mimeType: assetWithKey.mimeType,
      fileSize: assetWithKey.fileSize || r2Meta.contentLength,
      downloadsUsed: updatedDownloadsUsed,
      maxDownloads: entitlement?.maxDownloads ?? null,
    });
  } catch (error: any) {
    if (incrementedEntitlementId) {
      await OrderEntitlement.findByIdAndUpdate(incrementedEntitlementId, {
        $inc: { downloadsUsed: -1 },
      }).catch(() => {});
    }
    if (error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to generate download link.', 500);
  }
};

const loadAuthorizedActiveEntitlement = async (
  entitlementId: string,
  req: AuthRequest,
  options: { strictOwnerOnly?: boolean } = {}
): Promise<{ ok: true; entitlement: any; order: any } | { ok: false; statusCode: number; message: string }> => {
  if (!mongoose.Types.ObjectId.isValid(entitlementId)) {
    return { ok: false, statusCode: 400, message: 'Invalid entitlement ID.' };
  }

  const entitlement = await OrderEntitlement.findById(entitlementId).lean();
  if (!entitlement) {
    return { ok: false, statusCode: 404, message: 'Entitlement not found.' };
  }

  const isOwner = entitlement.user.toString() === req.user._id.toString();
  const isAdmin = req.user.role === 'admin';
  if (options.strictOwnerOnly ? !isOwner : !isOwner && !isAdmin) {
    return { ok: false, statusCode: 403, message: 'Not authorized to access this digital entitlement.' };
  }

  const order = await Order.findById(entitlement.order).lean();
  if (!order) {
    return { ok: false, statusCode: 404, message: 'Associated order not found.' };
  }

  if (options.strictOwnerOnly && order.user.toString() !== req.user._id.toString()) {
    return { ok: false, statusCode: 403, message: 'Not authorized to access this order.' };
  }

  if (!isPaidPaymentStatus(order.paymentStatus) || order.orderStatus === 'cancelled') {
    return { ok: false, statusCode: 403, message: 'Access denied: order payment is not verified.' };
  }

  const effectiveStatus = getEffectiveEntitlementStatus(entitlement as any);
  if (effectiveStatus === 'pending') {
    return {
      ok: false,
      statusCode: 403,
      message: 'Digital fulfilment is pending for this item. Please retry or contact support.',
    };
  }
  if (effectiveStatus === 'refunded') {
    return { ok: false, statusCode: 403, message: 'Access revoked because this order was refunded.' };
  }
  if (effectiveStatus === 'revoked') {
    return { ok: false, statusCode: 403, message: 'Access to this purchase has been revoked.' };
  }
  if (effectiveStatus === 'expired') {
    return { ok: false, statusCode: 403, message: 'Your access window for this purchase has expired.' };
  }

  return { ok: true, entitlement, order };
};

// GET /api/entitlements/me — buyer purchased digital library (never exposes keys or private URLs)
export const getMyEntitlements = async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 20));
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
    const deliveryFilter = typeof req.query.deliveryType === 'string' ? req.query.deliveryType.trim() : '';

    const dbFilter: Record<string, any> = { user: req.user._id };
    if (deliveryFilter) {
      dbFilter.deliveryType = deliveryFilter;
    }

    const rawEntitlements = await OrderEntitlement.find(dbFilter)
      .populate('product', 'title slug logo images category')
      .populate('bundle', 'title slug thumbnail images')
      .populate('order', '_id amount currency paymentStatus orderStatus createdAt razorpayPaymentId')
      .populate('licenseKey', 'keyLast4 status assignedAt')
      .populate('assets', 'assetType originalFilename mimeType fileSize version isActive')
      .sort({ createdAt: -1 })
      .lean();

    const now = new Date();
    const normalized = rawEntitlements.map((ent: any) => {
      const effectiveStatus = getEffectiveEntitlementStatus(ent, now);
      const isLifetime = ent.purchaseOption === 'lifetime' || ent.expiresAt === null;
      const activeAssets = Array.isArray(ent.assets)
        ? ent.assets.filter((a: any) => a && a.isActive !== false)
        : [];

      const { licenseKey, fulfilmentError, ...rest } = ent;
      return {
        ...rest,
        effectiveStatus,
        isExpired: effectiveStatus === 'expired',
        isLifetime,
        fulfilmentError: ent.status === 'pending' ? fulfilmentError || '' : '',
        licenseSummary: licenseKey
          ? {
              keyLast4: licenseKey.keyLast4 || '****',
              status: licenseKey.status,
              assignedAt: licenseKey.assignedAt || null,
            }
          : null,
        assets: activeAssets,
      };
    });

    const filtered =
      statusFilter && statusFilter !== 'all'
        ? normalized.filter((item: any) => item.effectiveStatus === statusFilter)
        : normalized;

    const total = filtered.length;
    const start = (page - 1) * limit;
    const paged = filtered.slice(start, start + limit);

    return sendPaginated(res, paged, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message || 'Failed to load purchased digital products.', 500);
  }
};

// GET /api/entitlements/:id/download or /api/entitlements/:id/download/:assetId
export const downloadEntitlementAsset = async (req: AuthRequest, res: Response) => {
  let incrementedEntitlementId: mongoose.Types.ObjectId | null = null;
  try {
    const entitlementId = String(req.params.id || '');
    const requestedAssetId = req.params.assetId ? String(req.params.assetId) : undefined;
    if (requestedAssetId && !mongoose.Types.ObjectId.isValid(requestedAssetId)) {
      return sendError(res, 'Invalid asset ID.', 400);
    }

    const authz = await loadAuthorizedActiveEntitlement(entitlementId, req);
    if (!authz.ok) {
      return sendError(res, authz.message, authz.statusCode);
    }

    const { entitlement, order } = authz;
    const assetIds = Array.isArray(entitlement.assets) ? entitlement.assets : [];

    let candidateAssets: any[] = [];
    if (assetIds.length > 0) {
      candidateAssets = await DigitalAsset.find({
        _id: { $in: assetIds },
        isActive: true,
        assetType: 'file',
      }).lean();
    } else if (entitlement.product) {
      candidateAssets = await DigitalAsset.find({
        product: entitlement.product,
        isActive: true,
        assetType: 'file',
        $or: [
          { purchaseOptionDuration: entitlement.purchaseOption },
          { purchaseOptionDuration: null },
          { purchaseOptionDuration: { $exists: false } },
        ],
      }).lean();
    } else if (Array.isArray(order.deliveryAssets) && order.deliveryAssets.length > 0) {
      candidateAssets = await DigitalAsset.find({
        _id: { $in: order.deliveryAssets },
        isActive: true,
        assetType: 'file',
      }).lean();
    }

    if (candidateAssets.length === 0) {
      return sendError(res, 'No downloadable files found for this entitlement.', 404);
    }

    const chosenPublic = requestedAssetId
      ? candidateAssets.find((a) => a._id.toString() === requestedAssetId)
      : candidateAssets[0];

    if (!chosenPublic) {
      return sendError(res, 'Requested file does not belong to this entitlement.', 403);
    }

    const assetWithKey = await DigitalAsset.findById(chosenPublic._id)
      .select('+privateObjectKey')
      .lean();

    if (!assetWithKey || !assetWithKey.isActive || !assetWithKey.privateObjectKey) {
      return sendError(res, 'Digital asset file is unavailable.', 404);
    }

    const r2Meta = await getFileMetadata(assetWithKey.privateObjectKey);
    if (!r2Meta) {
      return sendError(res, 'Digital asset file is missing from storage.', 404);
    }

    let updatedDownloadsUsed = entitlement.downloadsUsed ?? 0;
    if (entitlement.maxDownloads !== null && entitlement.maxDownloads !== undefined) {
      const updated = await OrderEntitlement.findOneAndUpdate(
        {
          _id: entitlement._id,
          status: 'active',
          $expr: { $lt: ['$downloadsUsed', '$maxDownloads'] },
        },
        { $inc: { downloadsUsed: 1 } },
        { new: true }
      );
      if (!updated) {
        return sendError(res, 'Maximum download limit reached for this purchase.', 403);
      }
      incrementedEntitlementId = updated._id;
      updatedDownloadsUsed = updated.downloadsUsed;
    }

    const { downloadUrl, expiresIn } = await generatePresignedDownloadUrl({
      objectKey: assetWithKey.privateObjectKey,
      downloadFilename: assetWithKey.originalFilename || 'streamkart-asset',
      expiresInSeconds: 120,
      verifyExists: false,
    });

    res.setHeader('Cache-Control', 'no-store');
    return sendSuccess(res, {
      downloadUrl,
      expiresIn,
      filename: assetWithKey.originalFilename,
      mimeType: assetWithKey.mimeType,
      fileSize: assetWithKey.fileSize || r2Meta.contentLength,
      downloadsUsed: updatedDownloadsUsed,
      maxDownloads: entitlement.maxDownloads ?? null,
    });
  } catch (error: any) {
    if (incrementedEntitlementId) {
      await OrderEntitlement.findByIdAndUpdate(incrementedEntitlementId, {
        $inc: { downloadsUsed: -1 },
      }).catch(() => {});
    }
    if (error instanceof R2StorageError || error instanceof FileValidationError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to generate download link.', 500);
  }
};

// GET /api/entitlements/:id/license — strict owner-only on-demand license reveal
export const getEntitlementLicenseKey = async (req: AuthRequest, res: Response) => {
  try {
    const authz = await loadAuthorizedActiveEntitlement(String(req.params.id || ''), req, {
      strictOwnerOnly: true,
    });
    if (!authz.ok) {
      return sendError(res, authz.message, authz.statusCode);
    }

    const { entitlement } = authz;
    if (entitlement.deliveryType !== 'license' || !entitlement.licenseKey) {
      return sendError(res, 'No license key is attached to this entitlement.', 404);
    }

    const keyDoc = await LicenseKey.findOne({
      _id: entitlement.licenseKey,
      assignedOrder: entitlement.order,
      assignedTo: req.user._id,
      status: 'assigned',
    })
      .select('+encryptedKey')
      .lean();

    if (!keyDoc || !keyDoc.encryptedKey) {
      return sendError(res, 'Assigned license key is unavailable or has been revoked.', 404);
    }

    const plaintextKey = decryptLicenseKey(keyDoc.encryptedKey);
    res.setHeader('Cache-Control', 'no-store');
    return sendSuccess(res, {
      licenseKey: plaintextKey,
      keyLast4: keyDoc.keyLast4,
      assignedAt: keyDoc.assignedAt,
      expiresAt: entitlement.expiresAt,
      purchaseOption: entitlement.purchaseOption,
    });
  } catch (error: any) {
    return sendError(res, error.message || 'Failed to retrieve license key.', 500);
  }
};

// GET /api/entitlements/:id/hosted-link — verified active buyer hosted/external URL access
export const getEntitlementHostedLink = async (req: AuthRequest, res: Response) => {
  try {
    const authz = await loadAuthorizedActiveEntitlement(String(req.params.id || ''), req);
    if (!authz.ok) {
      return sendError(res, authz.message, authz.statusCode);
    }

    const { entitlement } = authz;
    if (
      entitlement.deliveryType !== 'hosted_link' &&
      entitlement.deliveryType !== 'external_access'
    ) {
      return sendError(res, 'Hosted link access is not enabled for this delivery type.', 400);
    }

    const requestedAssetId = req.query.assetId ? String(req.query.assetId) : undefined;
    if (requestedAssetId && !mongoose.Types.ObjectId.isValid(requestedAssetId)) {
      return sendError(res, 'Invalid assetId.', 400);
    }

    let candidates: any[] = [];
    if (Array.isArray(entitlement.assets) && entitlement.assets.length > 0) {
      candidates = await DigitalAsset.find({
        _id: { $in: entitlement.assets },
        isActive: true,
        assetType: { $in: ['hosted_link', 'external_access'] },
      })
        .select('+privateExternalUrl +accessInstructions')
        .lean();
    }

    if (candidates.length === 0 && entitlement.product) {
      candidates = await DigitalAsset.find({
        product: entitlement.product,
        isActive: true,
        assetType: { $in: ['hosted_link', 'external_access'] },
        $or: [
          { purchaseOptionDuration: entitlement.purchaseOption },
          { purchaseOptionDuration: null },
          { purchaseOptionDuration: { $exists: false } },
        ],
      })
        .select('+privateExternalUrl +accessInstructions')
        .lean();
    }

    if (candidates.length === 0) {
      return sendError(res, 'No active hosted access link found for this purchase.', 404);
    }

    const chosen = requestedAssetId
      ? candidates.find((c) => c._id.toString() === requestedAssetId)
      : candidates[0];

    if (!chosen || !chosen.privateExternalUrl) {
      return sendError(res, 'Hosted access URL is unavailable for this purchase.', 404);
    }

    const safeUrl = validateSafeExternalUrl(chosen.privateExternalUrl);
    res.setHeader('Cache-Control', 'no-store');
    return sendSuccess(res, {
      url: safeUrl,
      instructions: chosen.accessInstructions || '',
      version: chosen.version,
      expiresAt: entitlement.expiresAt,
      purchaseOption: entitlement.purchaseOption,
    });
  } catch (error: any) {
    if (error instanceof FileValidationError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to retrieve hosted access link.', 500);
  }
};

// POST /api/entitlements/orders/:orderId/retry (Admin only: re-run fulfilment for pending bundle/order items)
export const retryOrderEntitlementFulfilment = async (req: AuthRequest, res: Response) => {
  try {
    const orderId = String(req.params.orderId || '');
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return sendError(res, 'Valid orderId is required.', 400);
    }

    const order = await Order.findById(orderId).lean();
    if (!order) return sendError(res, 'Order not found.', 404);

    if (!isPaidPaymentStatus(order.paymentStatus) || order.orderStatus === 'cancelled') {
      return sendError(res, 'Only paid non-cancelled orders can be re-fulfilled.', 400);
    }

    const entitlements = await activateEntitlementsForOrder(
      order as any,
      'admin_grant',
      req.user._id
    );

    return sendSuccess(res, { entitlements }, 'Order fulfilment retried.');
  } catch (error: any) {
    if (error instanceof PricingError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to retry order fulfilment.', 500);
  }
};
