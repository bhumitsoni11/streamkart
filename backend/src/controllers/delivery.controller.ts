import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Order } from '../models/Order';
import { DigitalAsset } from '../models/DigitalAsset';
import { OrderEntitlement } from '../models/OrderEntitlement';
import {
  generatePresignedDownloadUrl,
  getFileMetadata,
  R2StorageError,
} from '../services/r2.service';
import { isPaidPaymentStatus } from '../utils/pricing';
import { sendError, sendSuccess } from '../utils/response';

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
