import crypto from 'crypto';
import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Bundle } from '../models/Bundle';
import { Coupon } from '../models/Coupon';
import { CouponRedemption } from '../models/CouponRedemption';
import { Order, IOrderItemSnapshot } from '../models/Order';
import { OrderEntitlement } from '../models/OrderEntitlement';
import { PaymentTransaction } from '../models/PaymentTransaction';
import { Product } from '../models/Product';
import { sendPushNotification } from '../services/notification.service';
import {
  activateEntitlementsForOrder,
  revokeEntitlementsForOrderRefund,
} from '../services/entitlement.service';
import {
  fromPaise,
  getRazorpayClient,
  getRazorpayConfig,
  PaymentGatewayError,
  runWithOptionalTransaction,
  toPaise,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../services/razorpay.service';
import { getIO } from '../socket';
import { decryptLicenseKey } from '../utils/crypto';
import {
  resolveBundleOptionForCheckout,
  resolveProductOptionForCheckout,
  DurationType,
} from '../utils/d2c';
import { logger } from '../utils/logger';
import {
  calculateServerDiscount,
  isPaidPaymentStatus,
  PricingError,
  redeemCouponAtomically,
  validateCouponForUser,
} from '../utils/pricing';
import { sendError, sendSuccess } from '../utils/response';

interface NormalizedCheckoutLine {
  type: 'product' | 'bundle';
  id: string;
  selectedDuration?: string;
  quantity: number;
}

const normalizeRequestedCheckoutItems = (body: any): NormalizedCheckoutLine[] => {
  if (Array.isArray(body?.items) && body.items.length > 0) {
    if (body.items.length > 25) {
      throw new PricingError('Maximum 25 items allowed per checkout.', 400);
    }
    return body.items.map((raw: any) => {
      const id = String(raw?.id || raw?.productId || raw?.bundleId || raw?._id || '').trim();
      const type: 'product' | 'bundle' =
        raw?.type === 'bundle' || (raw?.bundleId && !raw?.productId) ? 'bundle' : 'product';
      const qty = raw?.quantity !== undefined ? Number(raw.quantity) : 1;
      if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        throw new PricingError(`Invalid ${type} ID in checkout items.`, 400);
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > (type === 'bundle' ? 10 : 50)) {
        throw new PricingError(`Invalid quantity for ${type} checkout item.`, 400);
      }
      return {
        type,
        id,
        selectedDuration: typeof raw?.selectedDuration === 'string' ? raw.selectedDuration : undefined,
        quantity: qty,
      };
    });
  }

  if (body?.bundleId) {
    const id = String(body.bundleId).trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new PricingError('Valid bundleId is required.', 400);
    }
    const qty = body?.quantity !== undefined ? Number(body.quantity) : 1;
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
      throw new PricingError('Bundle quantity must be an integer between 1 and 10.', 400);
    }
    return [
      {
        type: 'bundle',
        id,
        selectedDuration: typeof body?.selectedDuration === 'string' ? body.selectedDuration : undefined,
        quantity: qty,
      },
    ];
  }

  if (body?.productId) {
    const id = String(body.productId).trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new PricingError('Valid productId is required.', 400);
    }
    const qty = body?.quantity !== undefined ? Number(body.quantity) : 1;
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      throw new PricingError('Quantity must be an integer between 1 and 50.', 400);
    }
    return [
      {
        type: 'product',
        id,
        selectedDuration: typeof body?.selectedDuration === 'string' ? body.selectedDuration : undefined,
        quantity: qty,
      },
    ];
  }

  throw new PricingError('At least one product or bundle is required for checkout.', 400);
};

const emitPaymentVerifiedEvents = async (order: any) => {
  try {
    const io = getIO();
    const userIdStr = order.user?.toString();
    const orderIdStr = order._id?.toString();
    if (userIdStr) {
      io.to(`user_${userIdStr}`).emit('order_updated', {
        orderId: orderIdStr,
        paymentStatus: order.paymentStatus,
        orderStatus: order.orderStatus,
      });
    }
    if (orderIdStr) {
      io.to(`order_${orderIdStr}`).emit('payment_verified_redirect', { orderId: orderIdStr });
    }
  } catch {
    // Socket notifications are best-effort
  }

  if (order.user) {
    sendPushNotification(
      order.user.toString(),
      'Payment Verified',
      'Your Razorpay payment was confirmed and your digital access is now active.',
      'payment',
      `/dashboard/orders`,
      {
        type: 'PAYMENT_VERIFIED',
        orderId: order._id.toString(),
        eventKey: `RAZORPAY_VERIFIED_${order._id}`,
      }
    ).catch(() => {});
  }
};

const finalizeVerifiedRazorpayPayment = async (params: {
  order: any;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  webhookEventId?: string;
  paymentMeta?: Record<string, unknown>;
}) => {
  const { order, razorpayOrderId, razorpayPaymentId, webhookEventId, paymentMeta } = params;

  if (order.orderStatus === 'cancelled') {
    throw new PaymentGatewayError('Cannot verify payment for a cancelled order.', 409, 'ORDER_CANCELLED');
  }
  if (order.paymentStatus === 'refunded') {
    throw new PaymentGatewayError('Cannot verify payment for an already refunded order.', 409, 'ORDER_REFUNDED');
  }

  return runWithOptionalTransaction(async (session) => {
    const sessionOpt = session ? { session } : {};

    const updatedOrder = await Order.findOneAndUpdate(
      {
        _id: order._id,
        orderStatus: { $ne: 'cancelled' },
        paymentStatus: { $in: ['pending', 'pending_verification', 'failed', 'payment_rejected'] },
      },
      {
        $set: {
          paymentStatus: 'payment_verified',
          razorpayOrderId,
          razorpayPaymentId,
          paymentId: razorpayPaymentId,
        },
        $push: {
          timeline: { status: 'payment_verified', date: new Date() },
        },
      },
      { new: true, ...sessionOpt }
    );

    const activeOrder = updatedOrder || (await Order.findById(order._id, null, sessionOpt));
    if (!activeOrder) {
      throw new PaymentGatewayError('Order not found during payment finalization.', 404);
    }

    const alreadyProcessed = !updatedOrder && isPaidPaymentStatus(activeOrder.paymentStatus);

    const txUpdate: Record<string, any> = {
      $set: {
        status: 'captured',
        providerPaymentId: razorpayPaymentId,
        signatureVerificationStatus: 'verified',
        ...(webhookEventId ? { webhookEventId } : {}),
        ...(paymentMeta ? { 'metadata.lastPaymentCapture': paymentMeta } : {}),
      },
    };
    if (webhookEventId) {
      txUpdate.$addToSet = { processedWebhookEvents: webhookEventId };
    }

    let transaction = await PaymentTransaction.findOneAndUpdate(
      {
        providerOrderId: razorpayOrderId,
        provider: 'razorpay',
        status: { $nin: ['refunded', 'partially_refunded'] },
      },
      txUpdate,
      { new: true, ...sessionOpt }
    );

    if (!transaction) {
      transaction = await PaymentTransaction.findOne({ providerOrderId: razorpayOrderId });
      if (!transaction) {
        transaction = await PaymentTransaction.create({
          user: activeOrder.user,
          order: activeOrder._id,
          provider: 'razorpay',
          providerOrderId: razorpayOrderId,
          providerPaymentId: razorpayPaymentId,
          amount: activeOrder.amount,
          currency: activeOrder.currency || 'INR',
          status: 'captured',
          signatureVerificationStatus: 'verified',
          ...(webhookEventId
            ? { webhookEventId, processedWebhookEvents: [webhookEventId] }
            : {}),
          idempotencyKey: `rzp_capture_${razorpayOrderId}_${razorpayPaymentId}`,
          ...(paymentMeta ? { metadata: { lastPaymentCapture: paymentMeta } } : {}),
        });
      }
    }

    // Redeem coupon idempotently on first verified transition
    if (activeOrder.couponId) {
      const existingRedemption = await CouponRedemption.findOne({
        couponId: activeOrder.couponId,
        userId: activeOrder.user,
        orderId: activeOrder._id,
      });
      if (!existingRedemption) {
        await redeemCouponAtomically(activeOrder.couponId, activeOrder.user, activeOrder._id);
      }
    }

    // Activate or recover entitlements idempotently
    const entitlements = await activateEntitlementsForOrder(activeOrder, 'payment_verification');

    // Increment sales counters strictly once when transitioning from unpaid -> verified
    if (!alreadyProcessed) {
      if (Array.isArray(activeOrder.items) && activeOrder.items.length > 0) {
        for (const item of activeOrder.items) {
          if (item.product) {
            await Product.findByIdAndUpdate(item.product, { $inc: { totalSales: item.quantity || 1 } });
          } else if (item.bundle) {
            await Bundle.findByIdAndUpdate(item.bundle, { $inc: { totalSales: item.quantity || 1 } });
          }
        }
      } else if (activeOrder.product) {
        await Product.findByIdAndUpdate(activeOrder.product, { $inc: { totalSales: activeOrder.quantity || 1 } });
      } else if (activeOrder.bundle) {
        await Bundle.findByIdAndUpdate(activeOrder.bundle, { $inc: { totalSales: activeOrder.quantity || 1 } });
      }
    }

    return {
      alreadyProcessed,
      order: activeOrder,
      transaction,
      entitlements,
    };
  });
};

// POST /api/payments/razorpay/create-order
export const createRazorpayOrder = async (req: AuthRequest, res: Response) => {
  try {
    if (
      req.body?.paymentMethod === 'wallet' ||
      req.body?.useWallet === true ||
      Number(req.body?.walletAmount || 0) > 0
    ) {
      return sendError(
        res,
        'Existing wallet balances are refund-only and cannot be used as a payment method.',
        400
      );
    }

    const lines = normalizeRequestedCheckoutItems(req.body);
    const couponCode = typeof req.body?.couponCode === 'string' ? req.body.couponCode.trim() : '';

    const itemSnapshots: IOrderItemSnapshot[] = [];
    const productIdsForCoupon: string[] = [];
    const bundleIdsForCoupon: string[] = [];
    let serverSubtotal = 0;
    let serverOriginalSubtotal = 0;

    for (const line of lines) {
      if (line.type === 'product') {
        const product = await Product.findById(line.id);
        if (!product) return sendError(res, 'Product not found.', 404);
        if (product.status !== 'active') {
          return sendError(res, `Product '${product.title}' is not currently available.`, 400);
        }
        if (product.seller && product.seller.toString() === req.user._id.toString()) {
          return sendError(res, 'You cannot purchase your own listing.', 400);
        }

        let resolved;
        try {
          resolved = resolveProductOptionForCheckout(product as any, line.selectedDuration);
        } catch (err: any) {
          return sendError(res, err.message, 400);
        }

        serverSubtotal += resolved.price * line.quantity;
        serverOriginalSubtotal += (resolved.originalPrice ?? resolved.price) * line.quantity;
        productIdsForCoupon.push(product._id.toString());

        itemSnapshots.push({
          product: product._id,
          titleSnapshot: product.title,
          durationType: resolved.durationType,
          deliveryType: resolved.deliveryType,
          quantity: line.quantity,
          unitPriceSnapshot: resolved.price,
          originalUnitPriceSnapshot: resolved.originalPrice,
        });
      } else {
        const bundle = await Bundle.findById(line.id);
        if (!bundle) return sendError(res, 'Bundle not found.', 404);
        if (bundle.status !== 'active' || bundle.enabled === false) {
          return sendError(res, `Bundle '${bundle.title}' is not currently available.`, 400);
        }
        if (bundle.seller && bundle.seller.toString() === req.user._id.toString()) {
          return sendError(res, 'You cannot purchase your own bundle.', 400);
        }

        let resolvedBundle;
        try {
          resolvedBundle = resolveBundleOptionForCheckout(bundle as any, line.selectedDuration);
        } catch (err: any) {
          return sendError(res, err.message, 400);
        }

        if (resolvedBundle.includedProductIds.length > 0) {
          const activeIncludedCount = await Product.countDocuments({
            _id: { $in: resolvedBundle.includedProductIds },
            status: 'active',
          });
          if (activeIncludedCount !== resolvedBundle.includedProductIds.length) {
            return sendError(
              res,
              `Bundle '${bundle.title}' contains inactive or unavailable products.`,
              400
            );
          }
        }

        serverSubtotal += resolvedBundle.price * line.quantity;
        serverOriginalSubtotal += (resolvedBundle.originalPrice ?? resolvedBundle.price) * line.quantity;
        bundleIdsForCoupon.push(bundle._id.toString());

        itemSnapshots.push({
          bundle: bundle._id,
          titleSnapshot: bundle.title,
          durationType: resolvedBundle.durationType,
          deliveryType: 'external_access',
          quantity: line.quantity,
          unitPriceSnapshot: resolvedBundle.price,
          originalUnitPriceSnapshot: resolvedBundle.originalPrice,
        });
      }
    }

    serverSubtotal = Number(serverSubtotal.toFixed(2));
    serverOriginalSubtotal = Number(serverOriginalSubtotal.toFixed(2));

    let appliedCoupon: any = null;
    if (couponCode) {
      appliedCoupon = await validateCouponForUser(couponCode, req.user._id, {
        subtotal: serverSubtotal,
        ...(lines.length === 1 && lines[0].type === 'product' ? { productId: lines[0].id } : {}),
        ...(lines.length === 1 && lines[0].type === 'bundle' ? { bundleId: lines[0].id } : {}),
      });

      // Validate product/bundle applicability for multi-item carts too
      if (Array.isArray(appliedCoupon.applicableProducts) && appliedCoupon.applicableProducts.length > 0) {
        const eligibleSet = new Set(appliedCoupon.applicableProducts.map((id: any) => id.toString()));
        const matches = productIdsForCoupon.some((pid) => eligibleSet.has(pid));
        if (!matches) {
          return sendError(res, 'This coupon is not valid for the products in your order.', 400);
        }
      }
      if (Array.isArray(appliedCoupon.applicableBundles) && appliedCoupon.applicableBundles.length > 0) {
        const eligibleSet = new Set(appliedCoupon.applicableBundles.map((id: any) => id.toString()));
        const matches = bundleIdsForCoupon.some((bid) => eligibleSet.has(bid));
        if (!matches) {
          return sendError(res, 'This coupon is not valid for the bundles in your order.', 400);
        }
      }
    }

    const { originalAmount, discountAmount, finalAmount } = calculateServerDiscount(
      serverSubtotal,
      appliedCoupon
    );

    const primaryLine = itemSnapshots[0];
    const isSingleBundle = lines.length === 1 && lines[0].type === 'bundle';
    const orderType: 'product' | 'bundle' = isSingleBundle ? 'bundle' : 'product';
    const totalQty = itemSnapshots.reduce((sum, item) => sum + item.quantity, 0);
    const now = new Date();
    const orderId = new mongoose.Types.ObjectId();

    const baseOrderPayload: Record<string, any> = {
      _id: orderId,
      user: req.user._id,
      ...(lines.length === 1 && lines[0].type === 'product' ? { product: primaryLine.product } : {}),
      ...(isSingleBundle ? { bundle: primaryLine.bundle } : {}),
      orderType,
      selectedDuration: primaryLine.durationType,
      quantity: totalQty,
      currency: 'INR',
      items: itemSnapshots,
      priceSnapshot: {
        unitPrice: lines.length === 1 ? primaryLine.unitPriceSnapshot : serverSubtotal,
        originalUnitPrice: lines.length === 1 ? primaryLine.originalUnitPriceSnapshot : serverOriginalSubtotal,
        subtotal: originalAmount,
        discountAmount,
        finalAmount,
        currency: 'INR',
        capturedAt: now,
      },
      ...(appliedCoupon
        ? {
            discountSnapshot: {
              couponId: appliedCoupon._id,
              code: appliedCoupon.code,
              discountType: appliedCoupon.discountType,
              discountValue: appliedCoupon.discountValue,
              discountAmount,
            },
            couponCode: appliedCoupon.code,
            couponId: appliedCoupon._id,
          }
        : {}),
      purchaseMetadata: {
        source: 'razorpay_standard_checkout',
        userAgent: String(req.headers['user-agent'] || '').slice(0, 256),
      },
      isLegacy: false,
      amount: finalAmount,
      originalAmount,
      discountAmount,
      finalAmount,
      orderStatus: 'placed',
      refundStatus: 'none',
      refundedAmount: 0,
    };

    // Handle 100%-free coupon checkout without opening Razorpay (Razorpay requires >= ₹1 / 100 paise)
    if (finalAmount === 0) {
      if (!appliedCoupon) {
        baseOrderPayload.paymentMethod = 'coupon';
      }
      const freeOrder = await Order.create({
        ...baseOrderPayload,
        paymentMethod: 'coupon',
        paymentStatus: 'not_required',
        timeline: [
          { status: 'placed', date: now },
          { status: 'payment_verified', date: now },
        ],
      });

      if (appliedCoupon) {
        await redeemCouponAtomically(appliedCoupon._id, req.user._id, freeOrder._id);
      }

      await PaymentTransaction.create({
        user: req.user._id,
        order: freeOrder._id,
        provider: 'coupon',
        amount: 0,
        refundedAmount: 0,
        currency: 'INR',
        status: 'captured',
        signatureVerificationStatus: 'not_applicable',
        idempotencyKey: `free_order_${freeOrder._id}`,
        metadata: { source: '100_percent_coupon_checkout' },
      });

      const entitlements = await activateEntitlementsForOrder(freeOrder, 'payment_verification');

      return sendSuccess(
        res,
        {
          freeOrder: true,
          orderId: freeOrder._id,
          amount: 0,
          amountInr: 0,
          currency: 'INR',
          order: freeOrder,
          entitlements,
        },
        'Free order confirmed and entitlements activated.',
        201
      );
    }

    if (finalAmount < 1) {
      return sendError(res, 'Minimum payable amount for Razorpay checkout is ₹1.00 INR.', 400);
    }

    const amountPaise = toPaise(finalAmount);
    const { keyId } = getRazorpayConfig();
    const client = getRazorpayClient();

    const pendingOrder = await Order.create({
      ...baseOrderPayload,
      paymentMethod: 'razorpay',
      paymentStatus: 'pending',
      timeline: [{ status: 'placed', date: now }],
    });

    let razorpayOrder: any;
    try {
      razorpayOrder = await client.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: pendingOrder._id.toString(),
        notes: {
          orderId: pendingOrder._id.toString(),
          userId: req.user._id.toString(),
          orderType,
        },
      });
    } catch (gatewayErr: any) {
      await Order.findByIdAndUpdate(pendingOrder._id, {
        $set: { paymentStatus: 'failed' },
        $push: { timeline: { status: 'razorpay_order_creation_failed', date: new Date() } },
      }).catch(() => {});
      logger.error('Razorpay order creation failed:', gatewayErr?.message || 'Gateway error');
      return sendError(res, 'Unable to initialize Razorpay payment order. Please try again.', 502);
    }

    pendingOrder.razorpayOrderId = razorpayOrder.id;
    await pendingOrder.save();

    await PaymentTransaction.create({
      user: req.user._id,
      order: pendingOrder._id,
      provider: 'razorpay',
      providerOrderId: razorpayOrder.id,
      amount: finalAmount,
      refundedAmount: 0,
      currency: 'INR',
      status: 'created',
      signatureVerificationStatus: 'pending',
      idempotencyKey: `rzp_order_${razorpayOrder.id}`,
      metadata: {
        receipt: razorpayOrder.receipt || pendingOrder._id.toString(),
        amountPaise,
      },
    });

    return sendSuccess(
      res,
      {
        freeOrder: false,
        keyId,
        orderId: pendingOrder._id,
        razorpayOrderId: razorpayOrder.id,
        amount: amountPaise,
        amountInr: finalAmount,
        currency: 'INR',
        order: pendingOrder,
        prefill: {
          name: req.user?.name || '',
          email: req.user?.email || '',
          contact: req.user?.phone || '',
        },
      },
      'Razorpay order created successfully.',
      201
    );
  } catch (error: any) {
    if (error instanceof PricingError || error instanceof PaymentGatewayError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to create Razorpay order.', 500);
  }
};

// POST /api/payments/razorpay/verify
export const verifyRazorpayPayment = async (req: AuthRequest, res: Response) => {
  try {
    const razorpayOrderId = String(
      req.body?.razorpayOrderId || req.body?.razorpay_order_id || ''
    ).trim();
    const razorpayPaymentId = String(
      req.body?.razorpayPaymentId || req.body?.razorpay_payment_id || ''
    ).trim();
    const razorpaySignature = String(
      req.body?.razorpaySignature || req.body?.razorpay_signature || ''
    ).trim();
    const requestedOrderId = req.body?.orderId ? String(req.body.orderId).trim() : '';

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return sendError(
        res,
        'razorpayOrderId, razorpayPaymentId, and razorpaySignature are required.',
        400
      );
    }

    const orderQuery = requestedOrderId && mongoose.Types.ObjectId.isValid(requestedOrderId)
      ? await Order.findById(requestedOrderId)
      : await Order.findOne({ razorpayOrderId });

    if (!orderQuery) {
      return sendError(res, 'Order not found.', 404);
    }

    const isOwner = orderQuery.user.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return sendError(res, 'Not authorized to verify this payment.', 403);
    }

    if (orderQuery.razorpayOrderId && orderQuery.razorpayOrderId !== razorpayOrderId) {
      return sendError(res, 'Razorpay order ID does not match the order record.', 400);
    }

    const isSignatureValid = verifyRazorpayPaymentSignature({
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    });

    if (!isSignatureValid) {
      await PaymentTransaction.findOneAndUpdate(
        {
          providerOrderId: razorpayOrderId,
          status: { $in: ['created', 'authorized', 'failed'] },
        },
        {
          $set: {
            signatureVerificationStatus: 'failed',
            'metadata.lastInvalidSignatureAttemptAt': new Date().toISOString(),
          },
        }
      ).catch(() => {});

      logger.warn(`Invalid Razorpay signature rejected for order=${orderQuery._id}`);
      return sendError(res, 'Invalid Razorpay payment signature.', 400);
    }

    // Confirm payment state directly with Razorpay server API
    const client = getRazorpayClient();
    let paymentEntity: any;
    try {
      paymentEntity = await client.payments.fetch(razorpayPaymentId);
    } catch (gatewayErr: any) {
      logger.error('Razorpay payment fetch failed:', gatewayErr?.message || 'Gateway error');
      return sendError(res, 'Unable to verify payment status with Razorpay.', 502);
    }

    if (!paymentEntity || paymentEntity.order_id !== razorpayOrderId) {
      return sendError(res, 'Payment record does not belong to the expected Razorpay order.', 400);
    }
    if (String(paymentEntity.currency || 'INR').toUpperCase() !== 'INR') {
      return sendError(res, 'Unsupported payment currency.', 400);
    }

    const expectedPaise = toPaise(orderQuery.amount);
    if (Number(paymentEntity.amount) !== expectedPaise) {
      return sendError(res, 'Captured payment amount does not match server order total.', 400);
    }

    if (paymentEntity.status === 'failed') {
      await PaymentTransaction.findOneAndUpdate(
        { providerOrderId: razorpayOrderId, status: { $in: ['created', 'authorized'] } },
        { $set: { status: 'failed', providerPaymentId: razorpayPaymentId } }
      ).catch(() => {});
      await Order.findOneAndUpdate(
        { _id: orderQuery._id, paymentStatus: { $in: ['pending', 'pending_verification'] } },
        { $set: { paymentStatus: 'failed', razorpayPaymentId } }
      ).catch(() => {});
      return sendError(res, 'Razorpay reported this payment as failed.', 400);
    }

    if (paymentEntity.status === 'authorized' && typeof client.payments.capture === 'function') {
      paymentEntity = await client.payments.capture(razorpayPaymentId, expectedPaise, 'INR');
    }

    if (paymentEntity.status !== 'captured' && paymentEntity.status !== 'authorized') {
      return sendError(res, `Payment is in '${paymentEntity.status}' state and cannot be activated.`, 400);
    }

    const result = await finalizeVerifiedRazorpayPayment({
      order: orderQuery,
      razorpayOrderId,
      razorpayPaymentId,
      paymentMeta: {
        method: paymentEntity.method,
        status: paymentEntity.status,
        verifiedVia: 'client_verify',
      },
    });

    if (!result.alreadyProcessed) {
      await emitPaymentVerifiedEvents(result.order);
    }

    return sendSuccess(
      res,
      {
        verified: true,
        alreadyProcessed: result.alreadyProcessed,
        order: result.order,
        transaction: result.transaction,
        entitlements: result.entitlements,
      },
      result.alreadyProcessed
        ? 'Payment was already verified.'
        : 'Payment verified and entitlements activated.'
    );
  } catch (error: any) {
    if (error instanceof PricingError || error instanceof PaymentGatewayError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Payment verification failed.', 500);
  }
};

// POST /api/payments/razorpay/failed
export const markRazorpayPaymentFailed = async (req: AuthRequest, res: Response) => {
  try {
    const orderId = String(req.body?.orderId || '').trim();
    const razorpayOrderId = String(req.body?.razorpayOrderId || '').trim();
    const outcome = req.body?.outcome === 'cancelled' ? 'cancelled' : 'failed';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 300) : '';

    const order =
      orderId && mongoose.Types.ObjectId.isValid(orderId)
        ? await Order.findById(orderId)
        : razorpayOrderId
        ? await Order.findOne({ razorpayOrderId })
        : null;

    if (!order) {
      return sendError(res, 'Order not found.', 404);
    }
    if (order.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized to update this order.', 403);
    }

    // Never downgrade already verified, paid, or refunded orders
    if (isPaidPaymentStatus(order.paymentStatus) || order.paymentStatus === 'refunded') {
      return sendSuccess(res, { order, ignored: true }, 'Order payment state is already finalized.');
    }

    const updatedOrder = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: { $in: ['pending', 'pending_verification'] } },
      {
        ...(outcome === 'failed' ? { $set: { paymentStatus: 'failed' } } : {}),
        $push: {
          timeline: {
            status: outcome === 'cancelled' ? 'checkout_cancelled' : 'payment_failed',
            date: new Date(),
          },
        },
      },
      { new: true }
    );

    if (outcome === 'failed' && (order.razorpayOrderId || razorpayOrderId)) {
      await PaymentTransaction.findOneAndUpdate(
        {
          providerOrderId: order.razorpayOrderId || razorpayOrderId,
          status: { $in: ['created', 'authorized'] },
        },
        {
          $set: {
            status: 'failed',
            ...(reason ? { 'metadata.clientFailureReason': reason } : {}),
          },
        }
      ).catch(() => {});
    }

    return sendSuccess(
      res,
      { order: updatedOrder || order },
      outcome === 'cancelled' ? 'Checkout cancelled.' : 'Payment failure recorded.'
    );
  } catch (error: any) {
    return sendError(res, error.message || 'Failed to update payment failure status.', 500);
  }
};

// POST /api/payments/razorpay/webhook
export const handleRazorpayWebhook = async (req: Request, res: Response) => {
  try {
    const signature = String(req.header('x-razorpay-signature') || '').trim();
    const rawBody: Buffer | string | undefined = (req as any).rawBody;

    if (!signature) {
      return sendError(res, 'Missing Razorpay webhook signature.', 400);
    }
    if (!rawBody) {
      return sendError(res, 'Raw webhook payload is unavailable for signature verification.', 400);
    }

    const isValid = verifyRazorpayWebhookSignature(rawBody, signature);
    if (!isValid) {
      logger.warn('Rejected Razorpay webhook with invalid signature.');
      return sendError(res, 'Invalid webhook signature.', 401);
    }

    const payload = req.body || {};
    const event = String(payload.event || '').trim();
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const refundEntity = payload?.payload?.refund?.entity;

    const headerEventId = String(req.header('x-razorpay-event-id') || '').trim();
    const fallbackSeed = `${event}:${paymentEntity?.id || orderEntity?.id || refundEntity?.id || ''}:${
      paymentEntity?.status || refundEntity?.status || orderEntity?.status || ''
    }`;
    const eventId =
      headerEventId ||
      `rzp_evt_${crypto.createHash('sha256').update(fallbackSeed).digest('hex').slice(0, 24)}`;

    // Deduplicate already-processed webhook events
    const duplicateTx = await PaymentTransaction.findOne({
      $or: [{ webhookEventId: eventId }, { processedWebhookEvents: eventId }],
    })
      .select('_id')
      .lean();

    if (duplicateTx) {
      return sendSuccess(res, { received: true, duplicate: true, event }, 'Duplicate webhook ignored.');
    }

    const razorpayOrderId: string | undefined = paymentEntity?.order_id || orderEntity?.id;
    const razorpayPaymentId: string | undefined = paymentEntity?.id || refundEntity?.payment_id;

    if (event === 'payment.authorized') {
      if (!razorpayOrderId) {
        return sendSuccess(res, { received: true, ignored: true }, 'Missing order_id in authorized webhook.');
      }
      await PaymentTransaction.findOneAndUpdate(
        {
          providerOrderId: razorpayOrderId,
          status: 'created',
        },
        {
          $set: {
            status: 'authorized',
            ...(razorpayPaymentId ? { providerPaymentId: razorpayPaymentId } : {}),
            signatureVerificationStatus: 'verified',
            webhookEventId: eventId,
          },
          $addToSet: { processedWebhookEvents: eventId },
        }
      );
      return sendSuccess(res, { received: true, event }, 'Payment authorized webhook recorded.');
    }

    if (event === 'payment.captured' || event === 'order.paid') {
      let order = razorpayOrderId ? await Order.findOne({ razorpayOrderId }) : null;
      if (!order && orderEntity?.receipt && mongoose.Types.ObjectId.isValid(orderEntity.receipt)) {
        order = await Order.findById(orderEntity.receipt);
      }

      if (!order) {
        return sendSuccess(res, { received: true, ignored: true }, 'Order not found for webhook.');
      }

      const resolvedOrderId = razorpayOrderId || order.razorpayOrderId || '';
      const resolvedPaymentId = razorpayPaymentId || order.razorpayPaymentId || '';
      const capturedPaise = Number(paymentEntity?.amount ?? orderEntity?.amount_paid ?? toPaise(order.amount));
      const expectedPaise = toPaise(order.amount);

      if (capturedPaise < expectedPaise) {
        logger.warn(`Webhook amount mismatch for order=${order._id}`);
        return sendError(res, 'Captured webhook amount is less than order total.', 400);
      }

      const result = await finalizeVerifiedRazorpayPayment({
        order,
        razorpayOrderId: resolvedOrderId,
        razorpayPaymentId: resolvedPaymentId,
        webhookEventId: eventId,
        paymentMeta: {
          method: paymentEntity?.method,
          status: paymentEntity?.status || 'captured',
          verifiedVia: `webhook:${event}`,
        },
      });

      if (!result.alreadyProcessed) {
        await emitPaymentVerifiedEvents(result.order);
      }

      return sendSuccess(
        res,
        { received: true, duplicate: result.alreadyProcessed, event, orderId: result.order._id },
        'Payment capture webhook processed.'
      );
    }

    if (event === 'payment.failed') {
      if (!razorpayOrderId) {
        return sendSuccess(res, { received: true, ignored: true }, 'No order_id on failed payment webhook.');
      }

      const tx = await PaymentTransaction.findOneAndUpdate(
        {
          providerOrderId: razorpayOrderId,
          status: { $in: ['created', 'authorized'] },
        },
        {
          $set: {
            status: 'failed',
            ...(razorpayPaymentId ? { providerPaymentId: razorpayPaymentId } : {}),
            signatureVerificationStatus: 'verified',
            webhookEventId: eventId,
            'metadata.webhookFailureReason':
              paymentEntity?.error_description || paymentEntity?.error_reason || 'payment_failed',
          },
          $addToSet: { processedWebhookEvents: eventId },
        },
        { new: true }
      );

      // Out-of-order safety: never downgrade an already paid/verified/refunded order
      if (tx?.order) {
        await Order.findOneAndUpdate(
          {
            _id: tx.order,
            paymentStatus: { $in: ['pending', 'pending_verification'] },
          },
          {
            $set: {
              paymentStatus: 'failed',
              ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
            },
            $push: { timeline: { status: 'payment_failed', date: new Date() } },
          }
        );
      }

      return sendSuccess(res, { received: true, event }, 'Payment failure webhook processed.');
    }

    if (event === 'refund.created' || event === 'refund.processed' || event === 'refund.failed') {
      if (!refundEntity?.id || !razorpayPaymentId) {
        return sendSuccess(res, { received: true, ignored: true }, 'Incomplete refund webhook payload.');
      }

      const tx = await PaymentTransaction.findOne({ providerPaymentId: razorpayPaymentId });
      if (!tx) {
        return sendSuccess(res, { received: true, ignored: true }, 'Transaction not found for refund webhook.');
      }

      const refundId = String(refundEntity.id);
      const refundInr = fromPaise(Number(refundEntity.amount || 0));
      const webhookStatus: 'pending' | 'processed' | 'failed' =
        event === 'refund.failed' || refundEntity.status === 'failed'
          ? 'failed'
          : event === 'refund.processed' || refundEntity.status === 'processed'
          ? 'processed'
          : 'pending';

      const existingRefundIndex = (tx.refunds || []).findIndex((r) => r.refundId === refundId);
      if (existingRefundIndex >= 0) {
        tx.refunds[existingRefundIndex].status = webhookStatus;
      } else {
        tx.refunds.push({
          refundId,
          amount: refundInr,
          currency: String(refundEntity.currency || 'INR').toUpperCase(),
          status: webhookStatus,
          speed: refundEntity.speed_processed || refundEntity.speed_requested,
          reason: refundEntity.notes?.reason || '',
          createdAt: new Date(),
        });
      }

      const totalProcessedOrPending = tx.refunds
        .filter((r) => r.status !== 'failed')
        .reduce((sum, r) => sum + Number(r.amount || 0), 0);

      tx.refundedAmount = Number(Math.min(tx.amount, totalProcessedOrPending).toFixed(2));
      tx.lastRefundId = refundId;
      tx.webhookEventId = eventId;
      if (!tx.processedWebhookEvents.includes(eventId)) {
        tx.processedWebhookEvents.push(eventId);
      }

      const isFullRefund = tx.refundedAmount >= tx.amount;
      if (tx.refundedAmount > 0 && webhookStatus !== 'failed') {
        tx.status = isFullRefund ? 'refunded' : 'partially_refunded';
      }
      await tx.save();

      if (webhookStatus !== 'failed') {
        const orderUpdate: Record<string, any> = {
          $set: {
            refundedAmount: tx.refundedAmount,
            refundStatus: isFullRefund ? 'refunded' : 'partial',
            ...(isFullRefund ? { paymentStatus: 'refunded' } : {}),
          },
          ...(isFullRefund ? { $push: { timeline: { status: 'refunded', date: new Date() } } } : {}),
        };
        await Order.findByIdAndUpdate(tx.order, orderUpdate);

        if (isFullRefund && webhookStatus === 'processed') {
          await revokeEntitlementsForOrderRefund(tx.order, undefined, 'Razorpay full refund processed');
        }
      }

      return sendSuccess(res, { received: true, event, refundId }, 'Refund webhook processed.');
    }

    return sendSuccess(res, { received: true, event, ignored: true }, 'Webhook event acknowledged.');
  } catch (error: any) {
    if (error instanceof PaymentGatewayError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Webhook processing error.', 500);
  }
};

// POST /api/payments/razorpay/refund (Admin only)
export const initiateRazorpayRefund = async (req: AuthRequest, res: Response) => {
  const { orderId, amount, reason, speed, idempotencyKey } = req.body;

  if (!orderId || !mongoose.Types.ObjectId.isValid(String(orderId))) {
    return sendError(res, 'Valid orderId is required.', 400);
  }

  let lockedTransactionId: mongoose.Types.ObjectId | null = null;

  try {
    const order = await Order.findById(orderId);
    if (!order) return sendError(res, 'Order not found.', 404);

    if (order.paymentMethod !== 'razorpay') {
      return sendError(res, 'Only Razorpay-paid orders can be refunded via Razorpay.', 400);
    }
    if (!isPaidPaymentStatus(order.paymentStatus) && order.paymentStatus !== 'refunded') {
      return sendError(res, 'Unpaid orders cannot be refunded.', 400);
    }
    if (order.paymentStatus === 'refunded') {
      return sendError(res, 'Order has already been fully refunded.', 400);
    }

    // Acquire atomic refund lock on PaymentTransaction to block duplicate concurrent refund clicks
    const lockedTx = await PaymentTransaction.findOneAndUpdate(
      {
        order: order._id,
        provider: 'razorpay',
        status: { $in: ['captured', 'partially_refunded'] },
        'metadata.refundInProgress': { $ne: true },
      },
      {
        $set: { 'metadata.refundInProgress': true },
      },
      { new: true }
    );

    if (!lockedTx) {
      const existingTx = await PaymentTransaction.findOne({ order: order._id, provider: 'razorpay' }).lean();
      if (!existingTx) {
        return sendError(res, 'Captured Razorpay transaction not found for this order.', 404);
      }
      if ((existingTx.metadata as any)?.refundInProgress) {
        return sendError(res, 'A refund is already in progress for this order.', 409);
      }
      return sendError(res, `Refund not allowed while transaction is '${existingTx.status}'.`, 400);
    }

    lockedTransactionId = lockedTx._id;

    const cleanIdempotencyKey =
      typeof idempotencyKey === 'string' && idempotencyKey.trim()
        ? idempotencyKey.trim()
        : undefined;

    if (
      cleanIdempotencyKey &&
      (lockedTx.refunds || []).some((r) => r.idempotencyKey === cleanIdempotencyKey)
    ) {
      return sendError(res, 'Duplicate refund request rejected (idempotencyKey already processed).', 409);
    }

    const paymentId = lockedTx.providerPaymentId || order.razorpayPaymentId;
    if (!paymentId) {
      return sendError(res, 'Missing Razorpay payment ID for this order.', 400);
    }

    const alreadyRefunded = Number(lockedTx.refundedAmount || order.refundedAmount || 0);
    const remainingRefundable = Number((order.amount - alreadyRefunded).toFixed(2));
    if (remainingRefundable <= 0) {
      return sendError(res, 'No remaining refundable balance on this order.', 400);
    }

    const requestedRefundInr =
      amount !== undefined && amount !== null && amount !== ''
        ? Number(amount)
        : remainingRefundable;

    if (!Number.isFinite(requestedRefundInr) || requestedRefundInr <= 0) {
      return sendError(res, 'Refund amount must be greater than zero.', 400);
    }
    if (requestedRefundInr > remainingRefundable) {
      return sendError(
        res,
        `Refund amount (₹${requestedRefundInr}) exceeds remaining refundable balance (₹${remainingRefundable}).`,
        400
      );
    }

    const refundPaise = toPaise(requestedRefundInr);
    const client = getRazorpayClient();

    const rzpRefund = await client.payments.refund(paymentId, {
      amount: refundPaise,
      ...(speed === 'normal' || speed === 'optimum' ? { speed } : {}),
      notes: {
        orderId: order._id.toString(),
        reason: typeof reason === 'string' ? reason.slice(0, 250) : 'admin_refund',
        initiatedBy: req.user._id.toString(),
      },
    });

    const newRefundedTotal = Number((alreadyRefunded + requestedRefundInr).toFixed(2));
    const isFullRefund = newRefundedTotal >= order.amount;
    const refundRecordStatus: 'pending' | 'processed' | 'failed' =
      rzpRefund?.status === 'failed'
        ? 'failed'
        : rzpRefund?.status === 'processed'
        ? 'processed'
        : 'pending';

    const updatedTx = await PaymentTransaction.findByIdAndUpdate(
      lockedTx._id,
      {
        $set: {
          refundedAmount: newRefundedTotal,
          lastRefundId: rzpRefund.id,
          status: isFullRefund ? 'refunded' : 'partially_refunded',
        },
        $push: {
          refunds: {
            refundId: rzpRefund.id,
            ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
            amount: requestedRefundInr,
            currency: 'INR',
            status: refundRecordStatus,
            speed: speed === 'optimum' ? 'optimum' : 'normal',
            reason: typeof reason === 'string' ? reason.trim().slice(0, 500) : '',
            initiatedBy: req.user._id,
            createdAt: new Date(),
          },
        },
      },
      { new: true }
    );

    const updatedOrder = await Order.findByIdAndUpdate(
      order._id,
      {
        $set: {
          refundedAmount: newRefundedTotal,
          refundStatus: isFullRefund ? 'refunded' : 'partial',
          ...(isFullRefund ? { paymentStatus: 'refunded' } : {}),
        },
        $push: {
          timeline: {
            status: isFullRefund ? 'refunded' : 'partial_refund_initiated',
            date: new Date(),
          },
        },
      },
      { new: true }
    );

    let revokedCount = 0;
    if (isFullRefund) {
      revokedCount = await revokeEntitlementsForOrderRefund(
        order._id,
        req.user._id,
        typeof reason === 'string' && reason.trim() ? reason.trim() : 'Full refund issued'
      );
    }

    return sendSuccess(
      res,
      {
        refund: {
          refundId: rzpRefund.id,
          amount: requestedRefundInr,
          currency: 'INR',
          status: refundRecordStatus,
          isFullRefund,
          revokedEntitlements: revokedCount,
        },
        order: updatedOrder,
        transaction: updatedTx,
      },
      isFullRefund ? 'Full Razorpay refund initiated.' : 'Partial Razorpay refund initiated.'
    );
  } catch (error: any) {
    if (error instanceof PaymentGatewayError) {
      return sendError(res, error.message, error.statusCode);
    }
    logger.error('Razorpay refund error:', error?.message || 'Refund failed');
    return sendError(res, error?.message || 'Failed to initiate refund.', 500);
  } finally {
    if (lockedTransactionId) {
      await PaymentTransaction.findByIdAndUpdate(lockedTransactionId, {
        $unset: { 'metadata.refundInProgress': '' },
      }).catch(() => {});
    }
  }
};

// GET /api/payments/razorpay/orders/:orderId
export const getRazorpayOrderStatus = async (req: AuthRequest, res: Response) => {
  try {
    const orderId = String(req.params.orderId || '').trim();
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return sendError(res, 'Valid orderId is required.', 400);
    }

    const order = await Order.findById(orderId)
      .populate('product', 'title slug logo images category')
      .populate('bundle', 'title slug thumbnail images category')
      .lean();

    if (!order) {
      return sendError(res, 'Order not found.', 404);
    }

    const isOwner = order.user.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return sendError(res, 'Not authorized to view this order payment.', 403);
    }

    const [transaction, entitlements] = await Promise.all([
      PaymentTransaction.findOne({ order: order._id })
        .sort({ createdAt: -1 })
        .select('-processedWebhookEvents')
        .lean(),
      OrderEntitlement.find({ order: order._id })
        .populate('product', 'title slug logo images')
        .populate('assets', 'assetType originalFilename mimeType fileSize version isActive')
        .populate('licenseKey', '+encryptedKey status keyLast4 assignedAt')
        .lean(),
    ]);

    const now = new Date();
    const formattedEntitlements = entitlements.map((ent: any) => {
      const isActiveWindow =
        ent.status === 'active' &&
        isPaidPaymentStatus(order.paymentStatus) &&
        (!ent.expiresAt || new Date(ent.expiresAt) > now);

      let licenseDelivery: { keyLast4: string; status: string; key?: string } | null = null;
      if (ent.licenseKey) {
        licenseDelivery = {
          keyLast4: ent.licenseKey.keyLast4 || '****',
          status: ent.licenseKey.status,
          ...(isActiveWindow && isOwner && ent.licenseKey.encryptedKey
            ? { key: decryptLicenseKey(ent.licenseKey.encryptedKey) }
            : {}),
        };
      }

      const { licenseKey: _rawLicense, ...rest } = ent;
      return {
        ...rest,
        licenseDelivery,
      };
    });

    return sendSuccess(res, {
      order,
      transaction,
      entitlements: formattedEntitlements,
    });
  } catch (error: any) {
    return sendError(res, error.message || 'Failed to fetch order payment status.', 500);
  }
};
