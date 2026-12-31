import mongoose from 'mongoose';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { OrderEntitlement, IOrderEntitlement } from '../models/OrderEntitlement';
import { calculateEntitlementExpiry, DeliveryType, DurationType } from '../utils/d2c';
import { isPaidPaymentStatus, PricingError } from '../utils/pricing';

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

  // Prevent duplicate entitlement creation for the same purchase
  const existing = await OrderEntitlement.findOne({
    order: order._id,
    product: product._id,
  });

  if (existing) {
    return { entitlement: existing, created: false };
  }

  const expiresAt = calculateEntitlementExpiry(startsAt, purchaseOption);

  // Attach active DigitalAsset references (without selecting privateObjectKey)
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

  const entitlementId = new mongoose.Types.ObjectId();
  let allocatedLicenseKeyId: mongoose.Types.ObjectId | undefined;

  if (deliveryType === 'license') {
    const keyDoc = await allocateLicenseKeyAtomically({
      productId: product._id,
      durationType: purchaseOption,
      userId: order.user,
      orderId: order._id,
      entitlementId,
    });
    allocatedLicenseKeyId = keyDoc._id;
  }

  try {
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
