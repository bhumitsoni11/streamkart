import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { BundleOrder } from '../models/BundleOrder';
import { Bundle } from '../models/Bundle';
import { Coupon } from '../models/Coupon';
import { Message } from '../models/Message';
import { sendSuccess, sendError } from '../utils/response';
import { sendPushNotification } from '../services/notification.service';
import { 
  sendBundlePurchaseConfirmation, 
  sendPartialBundleDelivery, 
  sendBundleCompleteDelivery 
} from '../services/email.service';
import mongoose from 'mongoose';
import { User } from '../models/User';
import { CouponRedemption } from '../models/CouponRedemption';
import { getIO } from '../socket';
import {
  calculateServerDiscount,
  canCompleteOrDeliverOrder,
  creditSellerForVerifiedOrder,
  PricingError,
  redeemCouponAtomically,
  resolvePaymentMethodAndStatus,
  validateCouponForUser,
} from '../utils/pricing';

// POST /api/bundle-orders
export const createBundleOrder = async (req: AuthRequest, res: Response) => {
  let walletDeductedAmount = 0;
  let redeemedCouponId: mongoose.Types.ObjectId | null = null;
  const orderId = new mongoose.Types.ObjectId();

  try {
    const { bundleId, paymentMethod, paymentId, couponCode } = req.body;

    const bundle = await Bundle.findById(bundleId);
    if (!bundle) return sendError(res, 'Bundle not found.', 404);
    if (bundle.status !== 'active') return sendError(res, 'Bundle is not available.', 400);
    if (bundle.seller && bundle.seller.toString() === req.user._id.toString()) {
      return sendError(res, 'You cannot purchase your own bundle.', 400);
    }

    // Initial credentials tracking state
    const credentials = bundle.products.map(p => ({
      masterProductId: p.masterProduct,
      deliveryStatus: 'pending' as const,
    }));

    let appliedCoupon: any = null;
    if (couponCode) {
      appliedCoupon = await validateCouponForUser(couponCode, req.user._id);
    }

    const { originalAmount, discountAmount, finalAmount } = calculateServerDiscount(
      bundle.bundlePrice,
      appliedCoupon
    );

    const { paymentMethod: validatedMethod, initialPaymentStatus } = resolvePaymentMethodAndStatus(
      paymentMethod,
      finalAmount,
      Boolean(appliedCoupon)
    );

    let finalPaymentStatus: any = initialPaymentStatus;

    // If paying with wallet, atomically deduct amount from user's balance
    if (initialPaymentStatus === 'wallet_pending') {
      const updatedUser = await User.findOneAndUpdate(
        { _id: req.user._id, walletBalance: { $gte: finalAmount } },
        { $inc: { walletBalance: -finalAmount } },
        { new: true }
      );

      if (!updatedUser) {
        return sendError(res, 'Insufficient wallet balance for this bundle purchase. Please top up your wallet.', 400);
      }

      walletDeductedAmount = finalAmount;
      finalPaymentStatus = 'payment_verified';

      // Emit live wallet update to the buyer
      try {
        const io = getIO();
        io.to(`user_${req.user._id.toString()}`).emit('wallet_updated', {
          walletBalance: updatedUser.walletBalance,
          change: -finalAmount,
          reason: 'bundle_purchase',
          bundleId: bundle._id,
        });
      } catch (e) {}
    }

    if (appliedCoupon && finalPaymentStatus !== 'pending') {
      await redeemCouponAtomically(appliedCoupon._id, req.user._id, orderId);
      redeemedCouponId = appliedCoupon._id;
    }

    const initialTimeline = [{ status: 'placed', date: new Date() }];
    if (finalPaymentStatus === 'payment_verified' || finalPaymentStatus === 'not_required') {
      initialTimeline.push({ status: 'payment_verified', date: new Date() });
    }

    const order = await BundleOrder.create({
      _id: orderId,
      user: req.user._id,
      bundle: bundleId,
      seller: bundle.seller,
      amount: finalAmount,
      originalAmount,
      discountAmount,
      finalAmount,
      couponCode: appliedCoupon ? appliedCoupon.code : undefined,
      couponId: appliedCoupon ? appliedCoupon._id : undefined,
      paymentMethod: validatedMethod,
      paymentId: typeof paymentId === 'string' ? paymentId : '',
      paymentStatus: finalPaymentStatus,
      orderStatus: 'placed',
      credentials,
      timeline: initialTimeline,
    });

    // Send system message (only when seller exists)
    if (bundle.seller) {
      await Message.create({
        orderId: order._id,
        onModel: 'BundleOrder',
        senderId: bundle.seller,
        type: 'system',
        content: `Bundle Order placed successfully via StreamKart Wallet. Order ID: ${order._id}`,
      });
    }

    const user = await User.findById(req.user._id);
    if (user) {
      await sendBundlePurchaseConfirmation(user.email, user.name, bundle.title);
    }

    // Notify seller with push & in-app notification
    if (bundle.seller) {
      await sendPushNotification(
        bundle.seller.toString(),
        'New Order Received',
        `A customer purchased bundle: ${bundle.title}.`,
        'order',
        `/dashboard/chats/${order._id}`,
        {
          type: 'NEW_ORDER',
          orderId: order._id.toString(),
          productId: bundle._id.toString(),
          chatId: order._id.toString(),
          eventKey: `NEW_ORDER_${order._id}`,
        }
      );
    }

    return sendSuccess(res, order, 'Bundle order created.', 201);
  } catch (error: any) {
    if (walletDeductedAmount > 0) {
      await User.findByIdAndUpdate(req.user._id, { $inc: { walletBalance: walletDeductedAmount } }).catch(() => {});
    }
    if (redeemedCouponId) {
      await CouponRedemption.deleteOne({ couponId: redeemedCouponId, userId: req.user._id, orderId }).catch(() => {});
      await Coupon.findByIdAndUpdate(redeemedCouponId, { $inc: { usageCount: -1 } }).catch(() => {});
    }
    if (error instanceof PricingError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message);
  }
};

// GET /api/bundle-orders
export const getMyBundleOrders = async (req: AuthRequest, res: Response) => {
  try {
    const orders = await BundleOrder.find({ user: req.user._id })
      .populate('bundle', 'title thumbnail bannerImage')
      .populate('seller', 'name avatar')
      .sort('-createdAt');
    return sendSuccess(res, orders);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/bundle-orders/:id
export const getBundleOrder = async (req: AuthRequest, res: Response) => {
  try {
    const order = await BundleOrder.findById(req.params.id)
      .populate('bundle')
      .populate('user', 'name email avatar')
      .populate('seller', 'name email avatar')
      .populate('credentials.masterProductId', 'name imageUrl');

    if (!order) return sendError(res, 'Bundle Order not found.', 404);

    if (order.user._id.toString() !== req.user._id.toString() && 
        order.seller._id.toString() !== req.user._id.toString() &&
        req.user.role !== 'admin') {
      return sendError(res, 'Not authorized.', 403);
    }

    return sendSuccess(res, order);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// PUT /api/bundle-orders/:id/deliver/:masterProductId
export const deliverBundleCredential = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, pin, recoveryEmail, notes } = req.body;
    const { id, masterProductId } = req.params;

    const order = await BundleOrder.findById(id).populate('bundle');
    if (!order) return sendError(res, 'Order not found.', 404);

    if (order.seller.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized.', 403);
    }

    const gate = canCompleteOrDeliverOrder(order.paymentStatus, order.orderStatus);
    if (!gate.allowed) {
      return sendError(res, gate.reason || 'Order cannot be delivered.', 400);
    }

    // Find the specific credential slot
    const credIndex = order.credentials.findIndex(c => c.masterProductId.toString() === masterProductId);
    if (credIndex === -1) return sendError(res, 'Product not found in this bundle.', 404);

    const cred = order.credentials[credIndex];
    cred.email = email;
    cred.password = password;
    cred.pin = pin;
    cred.recoveryEmail = recoveryEmail;
    cred.notes = notes;
    cred.deliveryStatus = 'delivered';
    cred.deliveredAt = new Date();

    // Check if all credentials are delivered
    const allDelivered = order.credentials.every(c => c.deliveryStatus === 'delivered');
    const newStatus = allDelivered ? 'completed' : 'partial'; // Auto-complete if all delivered

    if (order.orderStatus !== newStatus) {
      order.orderStatus = newStatus;
      order.timeline.push({ status: newStatus, date: new Date() });
    }

    await order.save();

    // Handle Seller Earnings if bundle is fully completed (only for verified/paid orders)
    if (allDelivered) {
      try {
        await creditSellerForVerifiedOrder(order);
      } catch (err) {
        console.error('Failed to process seller earning during bundle completion:', err);
      }
    }

    // Create the message payload specifically for this product's credentials
    const message = await Message.create({
      orderId: order._id,
      onModel: 'BundleOrder',
      senderId: req.user._id,
      type: 'bundle_credentials',
      content: `Credentials delivered for product ID: ${masterProductId}`,
      metadata: {
        masterProductId,
        email,
        password,
        pin,
        recoveryEmail,
        notes
      }
    });
    const populatedMessage = await message.populate('senderId', 'name avatar');

    let popSysMsg;
    // Send email notifications (non-blocking — don't let email failures crash the request)
    try {
      const user = await User.findById(order.user);
      if (user) {
        let bundleTitle = 'Bundle';
        
        if (order.bundle) {
          bundleTitle = (order.bundle as any).title || 'Bundle';
        }

        // Fire and forget email notifications to avoid blocking the response
        sendPartialBundleDelivery(user.email, user.name, bundleTitle, 'a product').catch(console.error);
        
        if (allDelivered) {
          const sysMsg = await Message.create({
            orderId: order._id,
            onModel: 'BundleOrder',
            senderId: req.user._id,
            type: 'system',
            content: `Complete Bundle has been delivered.`,
          });
          popSysMsg = await sysMsg.populate('senderId', 'name avatar');
          sendBundleCompleteDelivery(user.email, user.name, bundleTitle).catch(console.error);
        }
      }
    } catch (emailErr) {
      // Log but don't crash
      console.error('Email notification failed:', emailErr);
    }

    try {
      const io = getIO();
      const deliveredCount = order.credentials.filter((c: any) => c.deliveryStatus === 'delivered').length;
      const totalCount = order.credentials.length;

      // Granular Bundle Socket Events
      io.to(`order_${order._id}`).emit('bundle_credential_delivered', {
        orderId: order._id,
        masterProductId,
        cred,
      });

      io.to(`order_${order._id}`).emit('bundle_progress_updated', {
        orderId: order._id,
        deliveredCount,
        totalCount,
        credentials: order.credentials,
        orderStatus: order.orderStatus,
      });

      if (allDelivered) {
        io.to(`order_${order._id}`).emit('bundle_completed', {
          orderId: order._id,
          orderStatus: order.orderStatus,
        });
      }

      const orderIdStr = order._id?.toString();
      const buyerIdStr = order.user?.toString();
      const sellerIdStr = order.seller?.toString();

      io.to(`order_${orderIdStr}`).emit('order_updated', order);
      io.to(`order_${orderIdStr}`).emit('new_message', populatedMessage);
      if (sellerIdStr) io.to(`user_${sellerIdStr}`).emit('new_message', populatedMessage);
      if (buyerIdStr) io.to(`user_${buyerIdStr}`).emit('new_message', populatedMessage);

      if (popSysMsg) {
        io.to(`order_${orderIdStr}`).emit('new_message', popSysMsg);
        if (sellerIdStr) io.to(`user_${sellerIdStr}`).emit('new_message', popSysMsg);
        if (buyerIdStr) io.to(`user_${buyerIdStr}`).emit('new_message', popSysMsg);
      }
    } catch (e) {
      console.error('Socket emit failed:', e);
    }

    // Send push notification to buyer
    sendPushNotification(
      order.user.toString(),
      allDelivered ? 'Bundle Order Completed!' : 'Bundle Credentials Updated',
      allDelivered ? 'Your complete bundle has been delivered. Check your chat.' : 'Seller updated bundle credentials. Check your order chat.',
      'order',
      `/dashboard/chats/${order._id}`,
      {
        type: 'ORDER_DELIVERED',
        orderId: order._id.toString(),
        chatId: order._id.toString(),
        eventKey: `BUNDLE_DELIVERED_${order._id}_${Date.now()}`,
      }
    ).catch(console.error);

    return sendSuccess(res, order);
  } catch (error: any) {
    console.error('deliverBundleCredential error:', error);
    return sendError(res, error.message);
  }
};
