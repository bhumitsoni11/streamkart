import { Response } from 'express';
import { Coupon } from '../models/Coupon';
import { CouponRedemption } from '../models/CouponRedemption';
import { Product } from '../models/Product';
import { Bundle } from '../models/Bundle';
import { sendSuccess, sendError } from '../utils/response';
import { AuthRequest } from '../middleware/auth';
import { calculateServerDiscount, validateCouponForUser, PricingError } from '../utils/pricing';

// Admin: Create a new coupon
export const createCoupon = async (req: AuthRequest, res: Response) => {
  try {
    const {
      code,
      discountType,
      discountValue,
      expiresAt,
      isActive,
      maxUsage,
      minPurchaseAmount,
      maxDiscountAmount,
      applicableProducts,
      applicableBundles,
      perUserLimit,
    } = req.body;

    if (!code || !discountType || discountValue === undefined) {
      return sendError(res, 'Code, discount type, and value are required.', 400);
    }

    if (discountType === 'percentage' && (discountValue < 1 || discountValue > 100)) {
      return sendError(res, 'Percentage discount must be between 1 and 100.', 400);
    }
    if (discountType === 'fixed' && discountValue <= 0) {
      return sendError(res, 'Fixed discount must be greater than 0.', 400);
    }

    const existing = await Coupon.findOne({ code: code.toUpperCase() });
    if (existing) {
      return sendError(res, 'Coupon code already exists.', 409);
    }

    const coupon = await Coupon.create({
      code: code.toUpperCase(),
      discountType,
      discountValue,
      expiresAt,
      isActive: isActive !== undefined ? isActive : true,
      maxUsage: maxUsage || 1,
      minPurchaseAmount: minPurchaseAmount !== undefined ? Number(minPurchaseAmount) : 0,
      maxDiscountAmount: maxDiscountAmount !== undefined ? Number(maxDiscountAmount) : null,
      applicableProducts: Array.isArray(applicableProducts) ? applicableProducts : [],
      applicableBundles: Array.isArray(applicableBundles) ? applicableBundles : [],
      perUserLimit: perUserLimit !== undefined ? Number(perUserLimit) : 1,
    });

    return sendSuccess(res, coupon, 'Coupon created successfully.', 201);
  } catch (error: any) {
    return sendError(res, error.message, 500);
  }
};

// Admin: Get all coupons
export const getCoupons = async (req: AuthRequest, res: Response) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 });
    
    // Attach redemption stats for admin
    const couponsWithStats = await Promise.all(
      coupons.map(async (coupon) => {
        const redemptions = await CouponRedemption.find({ couponId: coupon._id })
          .populate('userId', 'name email')
          .sort({ redeemedAt: -1 })
          .limit(5); // Show latest 5
        return {
          ...coupon.toObject(),
          recentRedemptions: redemptions
        };
      })
    );

    return sendSuccess(res, couponsWithStats, 'Coupons fetched successfully.', 200);
  } catch (error: any) {
    return sendError(res, error.message, 500);
  }
};

// Admin: Toggle active status
export const toggleCouponStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const coupon = await Coupon.findById(id);
    if (!coupon) return sendError(res, 'Coupon not found', 404);

    coupon.isActive = !coupon.isActive;
    await coupon.save();

    return sendSuccess(res, coupon, 'Coupon status updated.', 200);
  } catch (error: any) {
    return sendError(res, error.message, 500);
  }
};

// Admin: Delete coupon
export const deleteCoupon = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await Coupon.findByIdAndDelete(id);
    return sendSuccess(res, null, 'Coupon deleted.', 200);
  } catch (error: any) {
    return sendError(res, error.message, 500);
  }
};

// Public: Validate coupon during checkout
export const validateCoupon = async (req: AuthRequest, res: Response) => {
  try {
    const { couponCode, cartTotal, productId, bundleId } = req.body;

    if (!couponCode) return sendError(res, 'Coupon code is required.', 400);

    let serverBaseTotal = Number(cartTotal);
    if (productId) {
      const product = await Product.findById(productId).select('price status').lean();
      if (!product || product.status !== 'active') {
        return sendError(res, 'Product not found or inactive.', 404);
      }
      serverBaseTotal = product.price;
    } else if (bundleId) {
      const bundle = await Bundle.findById(bundleId).select('bundlePrice status').lean();
      if (!bundle || bundle.status !== 'active') {
        return sendError(res, 'Bundle not found or inactive.', 404);
      }
      serverBaseTotal = bundle.bundlePrice;
    }

    if (!Number.isFinite(serverBaseTotal) || serverBaseTotal <= 0) {
      return sendError(res, 'Valid cart total is required.', 400);
    }

    const coupon = await validateCouponForUser(couponCode, req.user._id, {
      subtotal: serverBaseTotal,
      productId,
      bundleId,
    });
    const { originalAmount, discountAmount, finalAmount } = calculateServerDiscount(
      serverBaseTotal,
      coupon
    );

    return sendSuccess(
      res,
      {
        originalAmount,
        discountAmount,
        finalAmount,
        couponId: coupon._id,
        code: coupon.code,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
      },
      'Coupon applied successfully.',
      200
    );
  } catch (error: any) {
    if (error instanceof PricingError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message, 500);
  }
};
