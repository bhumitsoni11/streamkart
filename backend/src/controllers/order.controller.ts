import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Order } from '../models/Order';
import { BundleOrder } from '../models/BundleOrder';
import { Transaction } from '../models/Transaction';
import { User } from '../models/User';
import crypto from 'crypto';
import { Product } from '../models/Product';
import { Coupon } from '../models/Coupon';
import { Message } from '../models/Message';
import mongoose from 'mongoose';
import { sendSuccess, sendError, sendPaginated } from '../utils/response';
import { getIO } from '../socket';
import { sendPushNotification } from '../services/notification.service';

import {
  calculateServerDiscount,
  canCompleteOrDeliverOrder,
  creditSellerForVerifiedOrder,
  PricingError,
  redeemCouponAtomically,
  resolvePaymentMethodAndStatus,
  validateCouponForUser,
} from '../utils/pricing';
import { CouponRedemption } from '../models/CouponRedemption';
import { resolveProductOptionForCheckout } from '../utils/d2c';

// POST /api/orders
export const createOrder = async (req: AuthRequest, res: Response) => {
  let walletDeductedAmount = 0;
  let redeemedCouponId: mongoose.Types.ObjectId | null = null;
  const orderId = new mongoose.Types.ObjectId();

  try {
    const {
      productId,
      selectedDuration,
      quantity = 1,
      paymentMethod,
      paymentId,
      sessionId,
      couponCode,
    } = req.body;

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      return sendError(res, 'Quantity must be an integer between 1 and 50.', 400);
    }

    const product = await Product.findById(productId);
    if (!product) return sendError(res, 'Product not found.', 404);
    if (product.status !== 'active') return sendError(res, 'Product is not available.', 400);
    if (product.seller && product.seller.toString() === req.user._id.toString()) {
      return sendError(res, 'You cannot purchase your own listing.', 400);
    }

    let resolvedOption;
    try {
      resolvedOption = resolveProductOptionForCheckout(product as any, selectedDuration);
    } catch (optErr: any) {
      return sendError(res, optErr.message, 400);
    }

    const serverSubtotal = Number((resolvedOption.price * qty).toFixed(2));

    let appliedCoupon: any = null;
    if (couponCode) {
      appliedCoupon = await validateCouponForUser(couponCode, req.user._id, {
        subtotal: serverSubtotal,
        productId: product._id,
      });
    }

    const { originalAmount, discountAmount, finalAmount } = calculateServerDiscount(
      serverSubtotal,
      appliedCoupon
    );

    const { paymentMethod: validatedMethod, initialPaymentStatus } = resolvePaymentMethodAndStatus(
      paymentMethod,
      finalAmount,
      Boolean(appliedCoupon)
    );

    let finalPaymentStatus: any = initialPaymentStatus;

    // Atomically deduct wallet balance before order creation
    if (initialPaymentStatus === 'wallet_pending') {
      const updatedUser = await User.findOneAndUpdate(
        { _id: req.user._id, walletBalance: { $gte: finalAmount } },
        { $inc: { walletBalance: -finalAmount } },
        { new: true }
      );

      if (!updatedUser) {
        return sendError(res, 'Insufficient wallet balance for this purchase. Please top up your wallet.', 400);
      }

      walletDeductedAmount = finalAmount;
      finalPaymentStatus = 'payment_verified';

      try {
        const io = getIO();
        io.to(`user_${req.user._id.toString()}`).emit('wallet_updated', {
          walletBalance: updatedUser.walletBalance,
          change: -finalAmount,
          reason: 'product_purchase',
          productId: product._id,
        });
      } catch (e) {}
    }

    // Redeem coupon atomically for instant orders (wallet or 100%-free coupon)
    if (appliedCoupon && finalPaymentStatus !== 'pending') {
      await redeemCouponAtomically(appliedCoupon._id, req.user._id, orderId);
      redeemedCouponId = appliedCoupon._id;
    }

    const initialTimeline = [{ status: 'placed', date: new Date() }];
    if (finalPaymentStatus === 'payment_verified' || finalPaymentStatus === 'not_required') {
      initialTimeline.push({ status: 'payment_verified', date: new Date() });
    }

    const now = new Date();
    const order = await Order.create({
      _id: orderId,
      user: req.user._id,
      product: product._id,
      ...(product.seller ? { seller: product.seller } : {}),
      orderType: product.isLegacy ? 'legacy' : 'product',
      selectedDuration: resolvedOption.durationType,
      quantity: qty,
      currency: 'INR',
      items: [
        {
          product: product._id,
          titleSnapshot: product.title,
          durationType: resolvedOption.durationType,
          deliveryType: resolvedOption.deliveryType,
          quantity: qty,
          unitPriceSnapshot: resolvedOption.price,
          originalUnitPriceSnapshot: resolvedOption.originalPrice,
        },
      ],
      priceSnapshot: {
        unitPrice: resolvedOption.price,
        originalUnitPrice: resolvedOption.originalPrice,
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
          }
        : {}),
      isLegacy: Boolean(product.isLegacy),
      amount: finalAmount,
      originalAmount,
      discountAmount,
      finalAmount,
      couponCode: appliedCoupon ? appliedCoupon.code : undefined,
      couponId: appliedCoupon ? appliedCoupon._id : undefined,
      paymentMethod: validatedMethod,
      paymentId: typeof paymentId === 'string' ? paymentId : '',
      sessionId: typeof sessionId === 'string' ? sessionId : undefined,
      paymentStatus: finalPaymentStatus,
      orderStatus: 'placed',
      timeline: initialTimeline,
    });

    // Increment product sales
    await Product.findByIdAndUpdate(productId, { $inc: { totalSales: qty } });

    // Legacy seller chat & push notifications (only when seller exists)
    if (product.seller && (finalPaymentStatus === 'payment_verified' || finalPaymentStatus === 'not_required')) {
      try {
        await Message.create({
          orderId: order._id,
          onModel: 'Order',
          senderId: req.user._id,
          content: `Hey, I've purchased ${product.title} | Duration: ${resolvedOption.durationType} | Price: ₹${finalAmount} via StreamKart Wallet. Please provide the required credentials.`,
          type: 'text',
          status: 'sent',
          metadata: { isAutomatedPurchaseMessage: true },
        });

        await Message.create({
          orderId: order._id,
          onModel: 'Order',
          senderId: product.seller,
          content: 'Payment completed via StreamKart Wallet. Waiting for seller to share credentials.',
          type: 'system',
          status: 'sent',
        });
      } catch (e) {
        console.error('Failed to create initial wallet purchase chat messages:', e);
      }
    }

    if (product.seller) {
      await sendPushNotification(
        product.seller.toString(),
        'New Order Received',
        `A customer purchased ${product.title}.`,
        'order',
        `/dashboard/chats/${order._id}`,
        {
          type: 'NEW_ORDER',
          orderId: order._id.toString(),
          productId: product._id.toString(),
          chatId: order._id.toString(),
          eventKey: `NEW_ORDER_${order._id}`,
        }
      );
    }

    return sendSuccess(res, order, 'Order placed successfully.', 201);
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

// GET /api/orders
export const getMyOrders = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;

    const userIdStr = req.user._id?.toString();
    const userObjId = mongoose.Types.ObjectId.isValid(userIdStr) ? new mongoose.Types.ObjectId(userIdStr) : null;

    

    const userConditions: any[] = [];
    if (userObjId) userConditions.push({ user: userObjId });
    if (userIdStr) userConditions.push({ user: userIdStr });

    const [allOrders, allBundleOrders] = await Promise.all([
      Order.find({ $or: userConditions })
        .populate('product', 'title logo price category')
        .populate('seller', 'name')
        .lean(),
      BundleOrder.find({ $or: userConditions })
        .populate('bundle', 'title thumbnail category')
        .populate('seller', 'name')
        .lean()
    ]);

    const mappedBundleOrders = allBundleOrders.map((b: any) => ({
      ...b,
      isBundle: true,
      product: b.bundle ? { _id: b.bundle._id, title: b.bundle.title, logo: b.bundle.thumbnail, price: b.bundlePrice, category: b.bundle.category } : null
    }));

    const combinedOrders = [...allOrders, ...mappedBundleOrders].sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    const total = combinedOrders.length;
    const paginatedOrders = combinedOrders.slice(skip, skip + limit);

    const { Review } = await import('../models/Review');
    const enrichedOrders = await Promise.all(
      paginatedOrders.map(async (order: any) => {
        let isReviewed = false;
        if (order.isBundle) {
          isReviewed = !!(await Review.exists({ user: req.user._id, bundle: order.product?._id }));
        } else {
          isReviewed = !!(await Review.exists({ user: req.user._id, product: order.product?._id }));
        }
        return { ...order, isReviewed };
      })
    );

    return sendPaginated(res, enrichedOrders, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/orders/:id
export const getOrder = async (req: AuthRequest, res: Response) => {
  try {
    let order: any = await Order.findById(req.params.id)
      .populate('product')
      .populate('seller', 'name email avatar')
      .populate('user', 'name email avatar')
      .lean();

    let isBundle = false;
    if (!order) {
      
      order = await BundleOrder.findById(req.params.id)
        .populate({
          path: 'bundle',
          populate: { path: 'products.masterProduct' }
        })
        .populate('seller', 'name email avatar')
        .populate('user', 'name email avatar')
        .populate('credentials.masterProductId', 'name imageUrl')
        .lean();
      isBundle = true;
    }

    if (!order) return sendError(res, 'Order not found.', 404);

    // Only the buyer, seller, or admin can view the order
    const isOwner = order.user?._id?.toString() === req.user._id.toString();
    const isSeller = order.seller?._id?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isSeller && !isAdmin) {
      return sendError(res, 'Not authorized.', 403);
    }

    const { Review } = await import('../models/Review');
    const query = isBundle 
      ? { user: req.user._id, bundle: order.bundle?._id || order.bundle }
      : { user: req.user._id, product: order.product?._id || order.product };
    const isReviewed = await Review.exists(query);

    return sendSuccess(res, { ...order, isReviewed: !!isReviewed });
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// PUT /api/orders/:id/status
export const updateOrderStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { orderStatus } = req.body;
    const allowedStatuses = ['placed', 'preparing', 'partial', 'delivered', 'completed', 'cancelled'];
    if (!orderStatus || !allowedStatuses.includes(orderStatus)) {
      return sendError(res, 'Invalid order status.', 400);
    }

    let order: any = await Order.findById(req.params.id);
    if (!order) {
      order = await BundleOrder.findById(req.params.id);
    }
    if (!order) return sendError(res, 'Order not found.', 404);

    // Authorization checks
    if (orderStatus === 'completed') {
      if (order.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
        return sendError(res, 'Only the buyer can complete the order', 403);
      }

      const gate = canCompleteOrDeliverOrder(order.paymentStatus, order.orderStatus);
      if (!gate.allowed) {
        return sendError(res, gate.reason || 'Order cannot be completed.', 400);
      }

      // Credit seller only when payment is genuinely verified/paid (idempotent via unique index)
      try {
        await creditSellerForVerifiedOrder(order);
      } catch (err) {
        console.error('Failed to process seller earning during completion:', err);
      }
    } else {
      if (order.seller?.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
        return sendError(res, 'Only the seller or admin can update the order status', 403);
      }
      if (['preparing', 'partial', 'delivered'].includes(orderStatus)) {
        const gate = canCompleteOrDeliverOrder(order.paymentStatus, order.orderStatus);
        if (!gate.allowed) {
          return sendError(res, gate.reason || 'Order payment is not verified.', 400);
        }
      }
    }

    order.orderStatus = orderStatus;
    if (!order.timeline) order.timeline = [];
    order.timeline.push({ status: orderStatus, date: new Date() });
    
    await order.save();

    // Notify via socket
    try {
      getIO().to(`order_${order._id}`).emit('order_updated', order);
    } catch (e) {}

    // Notify buyer
    // Fire and forget push notification
    sendPushNotification(
      order.user.toString(),
      'Order Update',
      `Your order status has been updated to: ${orderStatus}`,
      'order'
    ).catch(console.error);

    return sendSuccess(res, order, 'Order status updated.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/orders/seller/me
export const getSellerOrders = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const skip = (page - 1) * limit;

    

    const [allOrders, allBundleOrders] = await Promise.all([
      Order.find({ seller: req.user._id })
        .populate('product', 'title logo price')
        .populate('user', 'name email')
        .lean(),
      BundleOrder.find({ seller: req.user._id })
        .populate('bundle', 'title thumbnail')
        .populate('user', 'name email')
        .lean()
    ]);

    const mappedBundleOrders = allBundleOrders.map((b: any) => ({
      ...b,
      isBundle: true,
      product: b.bundle ? { _id: b.bundle._id, title: b.bundle.title, logo: b.bundle.thumbnail, price: b.bundlePrice } : null
    }));

    const combinedOrders = [...allOrders, ...mappedBundleOrders].sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    
    const total = combinedOrders.length;
    const paginatedOrders = combinedOrders.slice(skip, skip + limit);

    return sendPaginated(res, paginatedOrders, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/orders/:id/chat
export const getOrderChat = async (req: AuthRequest, res: Response) => {
  try {
    let order: any = await Order.findById(req.params.id);
    if (!order) {
      
      order = await BundleOrder.findById(req.params.id);
    }
    if (!order) return sendError(res, 'Order not found.', 404);

    const isOwner = order.user?.toString() === req.user._id.toString();
    const isSeller = order.seller?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isSeller && !isAdmin) return sendError(res, 'Not authorized.', 403);

    const messages = await Message.find({ orderId: order._id })
      .populate('senderId', 'name avatar')
      .sort({ createdAt: 1 })
      .lean();

    return sendSuccess(res, messages);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// POST /api/orders/:id/chat
export const sendOrderMessage = async (req: AuthRequest, res: Response) => {
  try {
    const { content, type = 'text', metadata } = req.body;
    let order: any = await Order.findById(req.params.id);
    let onModel: 'Order' | 'BundleOrder' = 'Order';
    if (!order) {
      
      order = await BundleOrder.findById(req.params.id);
      onModel = 'BundleOrder';
    }
    if (!order) return sendError(res, 'Order not found.', 404);

    const isOwner = order.user?.toString() === req.user._id.toString();
    const isSeller = order.seller?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isSeller && !isAdmin) return sendError(res, 'Not authorized.', 403);

    const message = await Message.create({
      orderId: order._id,
      onModel,
      senderId: req.user._id,
      content,
      type,
      metadata,
      status: 'sent'
    });

    const populatedMessage = await message.populate('senderId', 'name avatar');

    try {
      const io = getIO();
      const orderIdStr = order._id?.toString();
      const buyerIdStr = order.user?.toString();
      const sellerIdStr = order.seller?.toString();

      io.to(`order_${orderIdStr}`).emit('new_message', populatedMessage);
      if (sellerIdStr) io.to(`user_${sellerIdStr}`).emit('new_message', populatedMessage);
      if (buyerIdStr) io.to(`user_${buyerIdStr}`).emit('new_message', populatedMessage);
    } catch (e) {}

    // Send push notification to the other party (protecting private message contents)
    const recipientId = isOwner ? order.seller : order.user;
    const senderName = req.user?.name || 'User';
    await sendPushNotification(
      recipientId.toString(),
      'New Message',
      `${senderName} sent you a message on StreamKart.`,
      'system',
      `/dashboard/chats/${order._id}`,
      {
        type: 'NEW_MESSAGE',
        orderId: order._id.toString(),
        chatId: order._id.toString(),
        senderId: req.user._id.toString(),
      }
    );

    return sendSuccess(res, populatedMessage, 'Message sent', 201);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// PUT /api/orders/:id/deliver
export const deliverOrderCredentials = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, notes } = req.body;
    let order: any = await Order.findById(req.params.id);
    if (!order) {
      
      order = await BundleOrder.findById(req.params.id);
    }
    if (!order) return sendError(res, 'Order not found.', 404);

    if (order.seller?.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return sendError(res, 'Only seller or admin can deliver credentials.', 403);
    }

    const gate = canCompleteOrDeliverOrder(order.paymentStatus, order.orderStatus);
    if (!gate.allowed) {
      return sendError(res, gate.reason || 'Order cannot be delivered.', 400);
    }

    order.credentials = { email, password, notes };
    order.orderStatus = 'completed'; // Automatically complete upon delivery
    if (!order.timeline) order.timeline = [];
    order.timeline.push({ status: 'delivered', date: new Date() });
    order.timeline.push({ status: 'completed', date: new Date() });
    
    await order.save();

    // Credit seller only when payment is genuinely verified/paid (idempotent via unique index)
    try {
      await creditSellerForVerifiedOrder(order);
    } catch (err) {
      console.error('Failed to process seller earning during completion:', err);
    }

    // Create a system message for the delivery
    const message = await Message.create({
      orderId: order._id,
      senderId: req.user._id,
      content: 'Credentials have been delivered.',
      type: 'credentials',
      status: 'sent'
    });
    const populatedMessage = await message.populate('senderId', 'name avatar');

    try {
      const io = getIO();
      const orderIdStr = order._id?.toString();
      const buyerIdStr = order.user?.toString();
      const sellerIdStr = order.seller?.toString();

      io.to(`order_${orderIdStr}`).emit('order_updated', order);
      io.to(`order_${orderIdStr}`).emit('new_message', populatedMessage);
      if (sellerIdStr) io.to(`user_${sellerIdStr}`).emit('new_message', populatedMessage);
      if (buyerIdStr) io.to(`user_${buyerIdStr}`).emit('new_message', populatedMessage);
    } catch (e) {}

    // Fire and forget push notification
    sendPushNotification(
      order.user.toString(),
      'Order Delivered!',
      'Your credentials have been securely delivered. Check your order chat.',
      'order',
      `/dashboard/chats/${order._id}`,
      {
        type: 'ORDER_DELIVERED',
        orderId: order._id.toString(),
        chatId: order._id.toString(),
        eventKey: `ORDER_DELIVERED_${order._id}`,
      }
    ).catch(console.error);

    return sendSuccess(res, order, 'Credentials delivered successfully.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// PUT /api/orders/:id/seen
export const markMessagesSeen = async (req: AuthRequest, res: Response) => {
  try {
    let order: any = await Order.findById(req.params.id);
    if (!order) {
      order = await BundleOrder.findById(req.params.id);
    }
    if (!order) return sendError(res, 'Order not found.', 404);

    const isOwner = order.user?.toString() === req.user._id.toString();
    const isSeller = order.seller?.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isSeller && !isAdmin) {
      return sendError(res, 'Not authorized.', 403);
    }

    await Message.updateMany(
      { orderId: order._id, senderId: { $ne: req.user._id }, status: { $ne: 'seen' } },
      { $set: { status: 'seen' } }
    );
    
    try {
      getIO().to(`order_${order._id}`).emit('messages_seen', {
        userId: req.user._id,
        orderId: order._id
      });
    } catch (e) {}

    return sendSuccess(res, null, 'Marked as seen');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/orders/chats
export const getMyChats = async (req: AuthRequest, res: Response) => {
  try {
    const userIdStr = req.user._id?.toString();
    const userObjId = mongoose.Types.ObjectId.isValid(userIdStr) ? new mongoose.Types.ObjectId(userIdStr) : null;

    

    const userConditions: any[] = [];
    if (userObjId) userConditions.push({ user: userObjId }, { seller: userObjId });
    if (userIdStr) userConditions.push({ user: userIdStr }, { seller: userIdStr });
    
    // Fetch all active orders where user is either buyer or seller (excluding failed/rejected)
    const [orders, bundleOrders] = await Promise.all([
      Order.find({
        $or: userConditions,
        paymentStatus: { $nin: ['failed', 'payment_rejected'] }
      })
        .populate('user', 'name avatar')
        .populate('seller', 'name avatar')
        .populate('product', 'title logo')
        .lean(),
      BundleOrder.find({
        $or: userConditions,
        paymentStatus: { $nin: ['failed', 'payment_rejected'] }
      })
        .populate('user', 'name avatar')
        .populate('seller', 'name avatar')
        .populate('bundle', 'title thumbnail')
        .lean()
    ]);

    const mappedBundleOrders = bundleOrders.map((b: any) => ({
      ...b,
      isBundle: true,
      product: b.bundle ? { _id: b.bundle._id, title: b.bundle.title, logo: b.bundle.thumbnail } : null
    }));

    const allOrders = [...orders, ...mappedBundleOrders];

    // Fetch last message and unread count for each order concurrently
    const chats = await Promise.all(
      allOrders.map(async (order) => {
        const orderIdStr = order._id?.toString();
        const orderObjId = mongoose.Types.ObjectId.isValid(orderIdStr) ? new mongoose.Types.ObjectId(orderIdStr) : null;

        const orderConditions: any[] = [];
        if (orderObjId) orderConditions.push({ orderId: orderObjId });
        if (orderIdStr) orderConditions.push({ orderId: orderIdStr });

        const lastMessage = await Message.findOne({ $or: orderConditions })
          .sort({ createdAt: -1 })
          .populate('senderId', 'name avatar')
          .lean();

        const unreadConditions: any[] = [];
        if (userObjId) unreadConditions.push({ senderId: { $ne: userObjId } });
        if (userIdStr) unreadConditions.push({ senderId: { $ne: userIdStr } });

        const unreadCount = await Message.countDocuments({
          $or: orderConditions,
          $and: unreadConditions,
          status: { $ne: 'seen' }
        });

        // Use last message date, or fallback to order update/creation date
        const lastActivity = lastMessage 
          ? lastMessage.createdAt 
          : (order.updatedAt || order.createdAt);

        return {
          order,
          lastMessage,
          unreadCount,
          lastActivity
        };
      })
    );

    // Sort by last activity descending (newest first)
    chats.sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime());

    return sendSuccess(res, chats);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};


// GET /api/orders/chats/unread-count
export const getUnreadChatsCount = async (req: AuthRequest, res: Response) => {
  try {
    const userIdStr = req.user._id?.toString();
    const userObjId = mongoose.Types.ObjectId.isValid(userIdStr) ? new mongoose.Types.ObjectId(userIdStr) : null;

    

    const userConditions: any[] = [];
    if (userObjId) userConditions.push({ user: userObjId }, { seller: userObjId });
    if (userIdStr) userConditions.push({ user: userIdStr }, { seller: userIdStr });
    
    // Fetch all active orders where user is either buyer or seller
    const [orders, bundleOrders] = await Promise.all([
      Order.find({
        $or: userConditions,
        paymentStatus: { $nin: ['failed', 'payment_rejected'] }
      }).select('_id').lean(),
      BundleOrder.find({
        $or: userConditions,
        paymentStatus: { $nin: ['failed', 'payment_rejected'] }
      }).select('_id').lean()
    ]);

    const orderIds = [...orders, ...bundleOrders].map(o => o._id);
    const orderObjIds = orderIds.map(id => mongoose.Types.ObjectId.isValid(id?.toString()) ? new mongoose.Types.ObjectId(id?.toString()) : null).filter(Boolean);
    const orderStrIds = orderIds.map(id => id?.toString());

    const orderConditions: any[] = [];
    if (orderObjIds.length > 0) orderConditions.push({ orderId: { $in: orderObjIds } });
    if (orderStrIds.length > 0) orderConditions.push({ orderId: { $in: orderStrIds } });

    if (orderConditions.length === 0) {
      return sendSuccess(res, { count: 0 });
    }

    const unreadConditions: any[] = [];
    if (userObjId) unreadConditions.push({ senderId: { $ne: userObjId } });
    if (userIdStr) unreadConditions.push({ senderId: { $ne: userIdStr } });

    const totalUnreadCount = await Message.countDocuments({
      $or: orderConditions,
      $and: unreadConditions,
      status: { $ne: 'seen' }
    });

    return sendSuccess(res, { count: totalUnreadCount });
  } catch (error: any) {
    return sendError(res, error.message);
  }
};
