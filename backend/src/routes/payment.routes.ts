import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { paymentLimiter } from '../middleware/rateLimiter';
import { getPaymentSettings, submitPaymentProof } from '../controllers/payment.controller';
import {
  createRazorpayOrder,
  verifyRazorpayPayment,
  markRazorpayPaymentFailed,
  handleRazorpayWebhook,
  initiateRazorpayRefund,
  getRazorpayOrderStatus,
} from '../controllers/razorpay.controller';

const router = Router();

// Public configuration for legacy manual payment settings
router.get('/settings', getPaymentSettings);

// Submit manual payment proof (legacy)
router.post('/submit-proof', authenticate, submitPaymentProof);

// Razorpay Payment Engine
router.post('/razorpay/create-order', authenticate, paymentLimiter, createRazorpayOrder);
router.post('/razorpay/verify', authenticate, paymentLimiter, verifyRazorpayPayment);
router.post('/razorpay/failed', authenticate, paymentLimiter, markRazorpayPaymentFailed);
router.get('/razorpay/orders/:orderId', authenticate, getRazorpayOrderStatus);

// Razorpay Server Webhook (protected by raw-body HMAC-SHA256 X-Razorpay-Signature)
router.post('/razorpay/webhook', handleRazorpayWebhook);

// Admin Razorpay Refund Initiation (Full or Partial)
router.post(
  '/razorpay/refund',
  authenticate,
  authorize('admin'),
  paymentLimiter,
  initiateRazorpayRefund
);

export default router;
