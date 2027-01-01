import crypto from 'crypto';
import mongoose from 'mongoose';
import { Coupon } from '../models/Coupon';
import { CouponRedemption } from '../models/CouponRedemption';
import { Transaction } from '../models/Transaction';
import { User } from '../models/User';

export const PAID_PAYMENT_STATUSES = ['payment_verified', 'paid', 'not_required'] as const;
export const REVENUE_ELIGIBLE_PAYMENT_STATUSES = ['payment_verified', 'paid'] as const;
export const ALLOWED_CHECKOUT_PAYMENT_METHODS = ['razorpay', 'wallet', 'upi', 'coupon'] as const;

export type CheckoutPaymentMethod = (typeof ALLOWED_CHECKOUT_PAYMENT_METHODS)[number];

export interface CouponDiscountResult {
  originalAmount: number;
  discountAmount: number;
  finalAmount: number;
}

export class PricingError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export const isPaidPaymentStatus = (status?: string): boolean => {
  return Boolean(status && (PAID_PAYMENT_STATUSES as readonly string[]).includes(status));
};

export const isRevenueEligiblePaymentStatus = (status?: string): boolean => {
  return Boolean(status && (REVENUE_ELIGIBLE_PAYMENT_STATUSES as readonly string[]).includes(status));
};

export const canCompleteOrDeliverOrder = (
  paymentStatus?: string,
  orderStatus?: string
): { allowed: boolean; reason?: string } => {
  if (orderStatus === 'cancelled') {
    return { allowed: false, reason: 'Cancelled orders cannot be updated or delivered.' };
  }
  if (!isPaidPaymentStatus(paymentStatus)) {
    return {
      allowed: false,
      reason: 'Cannot deliver or complete an unpaid order. Payment must be verified first.',
    };
  }
  return { allowed: true };
};

export const calculateServerDiscount = (
  basePrice: number,
  coupon?: {
    discountType: 'percentage' | 'fixed';
    discountValue: number;
    maxDiscountAmount?: number | null;
  } | null
): CouponDiscountResult => {
  const safeBase = Number(basePrice);
  if (!Number.isFinite(safeBase) || safeBase < 0) {
    throw new PricingError('Invalid product price.', 400);
  }

  if (!coupon) {
    return {
      originalAmount: safeBase,
      discountAmount: 0,
      finalAmount: safeBase,
    };
  }

  let discountAmount = 0;
  if (coupon.discountType === 'percentage') {
    const pct = Math.max(0, Math.min(100, Number(coupon.discountValue) || 0));
    discountAmount = Number(((safeBase * pct) / 100).toFixed(2));
    if (
      coupon.maxDiscountAmount !== undefined &&
      coupon.maxDiscountAmount !== null &&
      Number.isFinite(Number(coupon.maxDiscountAmount))
    ) {
      discountAmount = Math.min(discountAmount, Math.max(0, Number(coupon.maxDiscountAmount)));
    }
  } else if (coupon.discountType === 'fixed') {
    discountAmount = Math.max(0, Number(coupon.discountValue) || 0);
  }

  if (discountAmount > safeBase) {
    discountAmount = safeBase;
  }

  const finalAmount = Math.max(0, Number((safeBase - discountAmount).toFixed(2)));
  return {
    originalAmount: safeBase,
    discountAmount,
    finalAmount,
  };
};

export const resolvePaymentMethodAndStatus = (
  requestedMethod: unknown,
  finalAmount: number,
  hasValidCoupon: boolean
): { paymentMethod: CheckoutPaymentMethod; initialPaymentStatus: 'pending' | 'not_required' | 'wallet_pending' } => {
  const method = (requestedMethod ?? 'razorpay') as string;
  if (!(ALLOWED_CHECKOUT_PAYMENT_METHODS as readonly string[]).includes(method)) {
    throw new PricingError('Invalid or unsupported payment method.', 400);
  }

  if (method === 'coupon') {
    if (!hasValidCoupon || finalAmount > 0) {
      throw new PricingError(
        'Coupon payment method is only permitted when a valid coupon covers 100% of the order amount.',
        400
      );
    }
    return { paymentMethod: 'coupon', initialPaymentStatus: 'not_required' };
  }

  if (finalAmount === 0) {
    return { paymentMethod: method as CheckoutPaymentMethod, initialPaymentStatus: 'not_required' };
  }

  if (method === 'wallet') {
    return { paymentMethod: 'wallet', initialPaymentStatus: 'wallet_pending' };
  }

  if (method === 'razorpay') {
    return { paymentMethod: 'razorpay', initialPaymentStatus: 'pending' };
  }

  return { paymentMethod: 'upi', initialPaymentStatus: 'pending' };
};

export interface CouponValidationContext {
  subtotal?: number;
  productId?: mongoose.Types.ObjectId | string;
  bundleId?: mongoose.Types.ObjectId | string;
}

export const validateCouponForUser = async (
  couponCode: string,
  userId: mongoose.Types.ObjectId | string,
  context: CouponValidationContext = {}
) => {
  if (typeof couponCode !== 'string' || !couponCode.trim()) {
    throw new PricingError('Coupon code is required.', 400);
  }

  const normalizedCode = couponCode.trim().toUpperCase();
  const coupon = await Coupon.findOne({ code: normalizedCode, isActive: true });
  if (!coupon) {
    throw new PricingError('Invalid or inactive coupon code.', 404);
  }

  if (coupon.expiresAt && new Date() > new Date(coupon.expiresAt)) {
    throw new PricingError('This coupon has expired.', 400);
  }

  if (coupon.usageCount >= coupon.maxUsage) {
    throw new PricingError('Coupon usage limit has been reached.', 400);
  }

  if (
    context.subtotal !== undefined &&
    coupon.minPurchaseAmount > 0 &&
    context.subtotal < coupon.minPurchaseAmount
  ) {
    throw new PricingError(
      `Minimum purchase amount of ₹${coupon.minPurchaseAmount} is required for this coupon.`,
      400
    );
  }

  if (Array.isArray(coupon.applicableProducts) && coupon.applicableProducts.length > 0 && context.productId) {
    const allowed = coupon.applicableProducts.some(
      (id) => id.toString() === context.productId!.toString()
    );
    if (!allowed) {
      throw new PricingError('This coupon is not valid for the selected product.', 400);
    }
  }

  if (Array.isArray(coupon.applicableBundles) && coupon.applicableBundles.length > 0 && context.bundleId) {
    const allowed = coupon.applicableBundles.some(
      (id) => id.toString() === context.bundleId!.toString()
    );
    if (!allowed) {
      throw new PricingError('This coupon is not valid for the selected bundle.', 400);
    }
  }

  const existingRedemption = await CouponRedemption.findOne({
    couponId: coupon._id,
    userId,
  });

  if (existingRedemption) {
    throw new PricingError('You have already used this coupon.', 400);
  }

  return coupon;
};

export const redeemCouponAtomically = async (
  couponId: mongoose.Types.ObjectId,
  userId: mongoose.Types.ObjectId,
  orderId: mongoose.Types.ObjectId
) => {
  try {
    await CouponRedemption.create({
      couponId,
      userId,
      orderId,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      throw new PricingError('You have already redeemed this coupon.', 400);
    }
    throw err;
  }

  const now = new Date();
  const updatedCoupon = await Coupon.findOneAndUpdate(
    {
      _id: couponId,
      isActive: true,
      $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
      $expr: { $lt: ['$usageCount', '$maxUsage'] },
    },
    { $inc: { usageCount: 1 } },
    { new: true }
  );

  if (!updatedCoupon) {
    await CouponRedemption.deleteOne({ couponId, userId, orderId });
    throw new PricingError('Coupon is expired, inactive, or usage limit has been reached.', 400);
  }

  return updatedCoupon;
};

export const creditSellerForVerifiedOrder = async (order: {
  _id: mongoose.Types.ObjectId;
  seller?: mongoose.Types.ObjectId | null;
  amount: number;
  paymentStatus: string;
}): Promise<boolean> => {
  // D2C orders owned directly by StreamKart have no third-party seller
  if (!order.seller) {
    return false;
  }

  if (!isRevenueEligiblePaymentStatus(order.paymentStatus)) {
    return false;
  }

  const grossAmount = Number(order.amount || 0);
  if (grossAmount <= 0) {
    return false;
  }

  const platformCommission = Number((grossAmount * 0.05).toFixed(2));
  const netEarning = Number((grossAmount - platformCommission).toFixed(2));
  const transactionId = 'TXN_' + crypto.randomBytes(8).toString('hex').toUpperCase();

  try {
    await Transaction.create({
      transactionId,
      order: order._id,
      seller: order.seller,
      grossAmount,
      platformCommission,
      netEarning,
      type: 'credit',
      status: 'completed',
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      return false;
    }
    throw err;
  }

  await User.findByIdAndUpdate(order.seller, {
    $inc: { walletBalance: netEarning },
  });

  return true;
};
