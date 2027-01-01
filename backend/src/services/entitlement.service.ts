import mongoose from 'mongoose';
import { Bundle } from '../models/Bundle';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { OrderEntitlement, IOrderEntitlement, EntitlementStatus } from '../models/OrderEntitlement';
import { Product } from '../models/Product';
import { calculateEntitlementExpiry, DeliveryType, DurationType, resolveProductOptionForCheckout } from '../utils/d2c';
import { isPaidPaymentStatus, PricingError } from '../utils/pricing';

export const getEffectiveEntitlementStatus = (
  entitlement: { status: EntitlementStatus; expiresAt?: Date | string | null },
  now: Date = new Date()
): EntitlementStatus => {
  if (
    entitlement.status === 'active' &&
    entitlement.expiresAt &&
    now.getTime() > new Date(entitlement.expiresAt).getTime()
  ) {
    return 'expired';
  }
  return entitlement.status;
};

export interface ActivateEntitlementParams {
  order: {
    _id: mongoose.Types.ObjectId;
    user: mongoose.Types.ObjectId;
    paymentStatus: string;
    orderStatus: string;
  };
  product: {
    _id: mongoose.Types.ObjectId;
    purchaseOptions?: Array<{
      durationType: DurationType;
      deliveryType: DeliveryType;
      accessRules?: { maxDownloads?: number | null };
    }>;
  };
  purchaseOption: DurationType;
  deliveryType: DeliveryType;
  maxDownloads?: number | null;
  bundleId?: mongoose.Types.ObjectId;
  activatedBy: 'payment_verification' | 'admin_grant';
  grantedByAdmin?: mongoose.Types.ObjectId;
  startsAt?: Date;
}

/**
 * Atomically allocates one available license key for a product/duration without
 * ever returning or logging the raw encrypted/plaintext key.
 */
export const allocateLicenseKeyAtomically = async (params: {
  productId: mongoose.Types.ObjectId | string;
  durationType: DurationType;
  userId: mongoose.Types.ObjectId | string;
  orderId: mongoose.Types.ObjectId | string;
  entitlementId?: mongoose.Types.ObjectId | string;
}) => {
  const { productId, durationType, userId, orderId, entitlementId } = params;

  const allocated = await LicenseKey.findOneAndUpdate(
    {
      product: productId,
      status: 'available',
      $or: [
        { purchaseOptionDuration: durationType },
        { purchaseOptionDuration: null },
        { purchaseOptionDuration: { $exists: false } },
      ],
    },
    {
      $set: {
        status: 'assigned',
        assignedTo: userId,
        assignedOrder: orderId,
        ...(entitlementId ? { assignedEntitlement: entitlementId } : {}),
        assignedAt: new Date(),
      },
    },
    {
      sort: { createdAt: 1 },
      new: true,
    }
  );

  if (!allocated) {
    throw new PricingError('No available license keys left in inventory for this product.', 409);
  }

  return allocated;
};

/**
 * Activates a customer entitlement ONLY after verified payment or explicit admin grant.
 * Enforces unique (order, product) idempotency to prevent duplicate entitlement creation.
 */
export const activateOrderEntitlement = async (
  params: ActivateEntitlementParams
): Promise<{ entitlement: IOrderEntitlement; created: boolean }> => {
  const {
    order,
    product,
    purchaseOption,
    deliveryType,
    maxDownloads = null,
    bundleId,
    activatedBy,
    grantedByAdmin,
    startsAt = new Date(),
  } = params;

  if (order.orderStatus === 'cancelled') {
    throw new PricingError('Cannot activate entitlement for a cancelled order.', 400);
  }

  if (activatedBy === 'payment_verification') {
    if (!isPaidPaymentStatus(order.paymentStatus)) {
      throw new PricingError(
        'Access cannot be activated until payment is verified.',
        400
      );
    }
  } else if (activatedBy === 'admin_grant') {
    if (!grantedByAdmin) {
      throw new PricingError('Admin identifier is required for manual entitlement grants.', 403);
    }
  } else {
    throw new PricingError('Invalid entitlement activation source.', 400);
  }

  // Prevent duplicate entitlement creation for the same purchase (upgrade if previously staged 'pending')
  const existing = await OrderEntitlement.findOne({
    order: order._id,
    product: product._id,
  });

  if (existing && existing.status !== 'pending') {
    return { entitlement: existing, created: false };
  }

  const expiresAt = calculateEntitlementExpiry(startsAt, purchaseOption);

  // Attach active DigitalAsset references (without selecting privateObjectKey or privateExternalUrl)
  const matchingAssets = await DigitalAsset.find({
    product: product._id,
    isActive: true,
    $or: [
      { purchaseOptionDuration: purchaseOption },
      { purchaseOptionDuration: null },
      { purchaseOptionDuration: { $exists: false } },
    ],
  })
    .select('_id')
    .lean();

  const entitlementId = existing ? existing._id : new mongoose.Types.ObjectId();
  let allocatedLicenseKeyId: mongoose.Types.ObjectId | undefined = existing?.licenseKey;

  if (deliveryType === 'license' && !allocatedLicenseKeyId) {
    try {
      const keyDoc = await allocateLicenseKeyAtomically({
        productId: product._id,
        durationType: purchaseOption,
        userId: order.user,
        orderId: order._id,
        entitlementId,
      });
      allocatedLicenseKeyId = keyDoc._id;
    } catch (allocErr: any) {
      // If another concurrent request for this exact (order, product) already succeeded, return it cleanly
      const concurrentExisting = await OrderEntitlement.findOne({
        order: order._id,
        product: product._id,
      });
      if (concurrentExisting && concurrentExisting.status !== 'pending') {
        return { entitlement: concurrentExisting, created: false };
      }
      throw allocErr;
    }
  }

  try {
    if (existing && existing.status === 'pending') {
      const activated = await OrderEntitlement.findByIdAndUpdate(
        existing._id,
        {
          $set: {
            status: 'active',
            fulfilmentError: '',
            startsAt,
            expiresAt,
            deliveryType,
            purchaseOption,
            maxDownloads,
            assets: matchingAssets.map((a) => a._id),
            activatedBy,
            ...(allocatedLicenseKeyId ? { licenseKey: allocatedLicenseKeyId } : {}),
            ...(grantedByAdmin ? { grantedByAdmin } : {}),
          },
        },
        { new: true }
      );
      return { entitlement: activated || existing, created: false };
    }

    const entitlement = await OrderEntitlement.create({
      _id: entitlementId,
      user: order.user,
      order: order._id,
      product: product._id,
      ...(bundleId ? { bundle: bundleId } : {}),
      purchaseOption,
      deliveryType,
      startsAt,
      expiresAt,
      status: 'active',
      fulfilmentError: '',
      maxDownloads,
      downloadsUsed: 0,
      ...(allocatedLicenseKeyId ? { licenseKey: allocatedLicenseKeyId } : {}),
      assets: matchingAssets.map((a) => a._id),
      activatedBy,
      ...(grantedByAdmin ? { grantedByAdmin } : {}),
    });

    return { entitlement, created: true };
  } catch (err: any) {
    // Roll back license key assignment if a concurrent request beat the unique index
    if (allocatedLicenseKeyId) {
      await LicenseKey.findOneAndUpdate(
        { _id: allocatedLicenseKeyId, assignedEntitlement: entitlementId },
        {
          $set: { status: 'available' },
          $unset: { assignedTo: '', assignedOrder: '', assignedEntitlement: '', assignedAt: '' },
        }
      ).catch(() => {});
    }

    if (err?.code === 11000) {
      const concurrentExisting = await OrderEntitlement.findOne({
        order: order._id,
        product: product._id,
      });
      if (concurrentExisting) {
        return { entitlement: concurrentExisting, created: false };
      }
    }
    throw err;
  }
};

/**
 * Activates entitlements for every eligible D2C product (including included products of D2C bundles)
 * covered by a verified paid Order. Safe for idempotent retries and recovery after partial failure.
 */
export const activateEntitlementsForOrder = async (
  order: {
    _id: mongoose.Types.ObjectId;
    user: mongoose.Types.ObjectId;
    product?: mongoose.Types.ObjectId;
    bundle?: mongoose.Types.ObjectId;
    orderType?: string;
    selectedDuration?: DurationType;
    paymentStatus: string;
    orderStatus: string;
    items?: Array<{
      product?: mongoose.Types.ObjectId;
      bundle?: mongoose.Types.ObjectId;
      durationType?: DurationType;
      deliveryType?: DeliveryType;
    }>;
  },
  activatedBy: 'payment_verification' | 'admin_grant' = 'payment_verification',
  grantedByAdmin?: mongoose.Types.ObjectId
): Promise<IOrderEntitlement[]> => {
  const targets: Array<{
    productId: mongoose.Types.ObjectId;
    bundleId?: mongoose.Types.ObjectId;
    durationType: DurationType;
  }> = [];

  const seenProductIds = new Set<string>();
  const addTarget = (productId: any, durationType: DurationType, bundleId?: any) => {
    const pidStr = productId?.toString?.();
    if (!pidStr || seenProductIds.has(pidStr)) return;
    seenProductIds.add(pidStr);
    targets.push({
      productId: new mongoose.Types.ObjectId(pidStr),
      durationType,
      ...(bundleId ? { bundleId: new mongoose.Types.ObjectId(bundleId.toString()) } : {}),
    });
  };

  if (Array.isArray(order.items) && order.items.length > 0) {
    for (const item of order.items) {
      const duration = item.durationType || order.selectedDuration || '1_month';
      if (item.product) {
        addTarget(item.product, duration, item.bundle);
      } else if (item.bundle) {
        const bundle = await Bundle.findById(item.bundle).select('includedProducts').lean();
        if (bundle && Array.isArray(bundle.includedProducts)) {
          for (const inc of bundle.includedProducts) {
            addTarget(inc.product, duration, item.bundle);
          }
        }
      }
    }
  } else if (order.bundle) {
    const duration = order.selectedDuration || '1_month';
    const bundle = await Bundle.findById(order.bundle).select('includedProducts').lean();
    if (bundle && Array.isArray(bundle.includedProducts)) {
      for (const inc of bundle.includedProducts) {
        addTarget(inc.product, duration, order.bundle);
      }
    }
  } else if (order.product) {
    addTarget(order.product, order.selectedDuration || '1_month');
  }

  const entitlements: IOrderEntitlement[] = [];
  const startsAt = new Date();

  for (const target of targets) {
    const product = await Product.findById(target.productId).lean();
    if (!product) continue;

    let deliveryType: DeliveryType = 'external_access';
    let maxDownloads: number | null = null;
    try {
      const resolved = resolveProductOptionForCheckout(product as any, target.durationType);
      deliveryType = resolved.deliveryType;
      maxDownloads = resolved.accessRules?.maxDownloads ?? null;
    } catch {
      const matchedOpt = (product.purchaseOptions || []).find(
        (opt: any) => opt.durationType === target.durationType
      );
      if (matchedOpt) {
        deliveryType = matchedOpt.deliveryType;
        maxDownloads = matchedOpt.accessRules?.maxDownloads ?? null;
      }
    }

    try {
      const { entitlement } = await activateOrderEntitlement({
        order,
        product: product as any,
        purchaseOption: target.durationType,
        deliveryType,
        maxDownloads,
        bundleId: target.bundleId,
        activatedBy,
        grantedByAdmin,
        startsAt,
      });
      entitlements.push(entitlement);
    } catch (err: any) {
      // Partial bundle fulfilment resilience: stage pending entitlement so ready bundle items still activate
      if (err instanceof PricingError && err.statusCode === 409) {
        const pendingExisting = await OrderEntitlement.findOne({
          order: order._id,
          product: target.productId,
        });
        if (pendingExisting) {
          entitlements.push(pendingExisting);
          continue;
        }
        const pendingDoc = await OrderEntitlement.create({
          _id: new mongoose.Types.ObjectId(),
          user: order.user,
          order: order._id,
          product: target.productId,
          ...(target.bundleId ? { bundle: target.bundleId } : {}),
          purchaseOption: target.durationType,
          deliveryType,
          startsAt,
          expiresAt: calculateEntitlementExpiry(startsAt, target.durationType),
          status: 'pending',
          fulfilmentError: err.message,
          maxDownloads,
          downloadsUsed: 0,
          assets: [],
          activatedBy,
          ...(grantedByAdmin ? { grantedByAdmin } : {}),
        });
        entitlements.push(pendingDoc);
        continue;
      }
      throw err;
    }
  }

  return entitlements;
};

/**
 * Revokes all active or pending entitlements and assigned license keys when an order is refunded.
 */
export const revokeEntitlementsForOrderRefund = async (
  orderId: mongoose.Types.ObjectId | string,
  revokedByAdmin?: mongoose.Types.ObjectId,
  reason = 'Payment refunded'
): Promise<number> => {
  const now = new Date();
  const result = await OrderEntitlement.updateMany(
    { order: orderId, status: { $in: ['active', 'pending'] } },
    {
      $set: {
        status: 'refunded',
        revokedAt: now,
        ...(revokedByAdmin ? { revokedBy: revokedByAdmin } : {}),
        revocationReason: reason,
      },
    }
  );

  await LicenseKey.updateMany(
    { assignedOrder: orderId, status: { $in: ['assigned', 'reserved'] } },
    {
      $set: {
        status: 'revoked',
        revokedAt: now,
        ...(revokedByAdmin ? { revokedBy: revokedByAdmin } : {}),
        revokedReason: reason,
      },
    }
  );

  return result.modifiedCount ?? 0;
};
