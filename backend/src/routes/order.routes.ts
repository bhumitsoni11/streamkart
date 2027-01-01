import { Router } from 'express';
import {
  createOrder,
  getMyOrders,
  getSellerOrders,
  getOrder,
  updateOrderStatus,
  getOrderChat,
  sendOrderMessage,
  deliverOrderCredentials,
  markMessagesSeen,
  getMyChats,
  getUnreadChatsCount
} from '../controllers/order.controller';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { getOrderDeliverableAssets, downloadOrderAsset } from '../controllers/delivery.controller';

const router = Router();

router.post('/', authenticate, createOrder);
router.get('/', authenticate, getMyOrders);
router.get('/chats/unread-count', authenticate, getUnreadChatsCount);
router.get('/chats', authenticate, getMyChats);
router.get('/seller/me', authenticate, authorize('seller', 'admin'), getSellerOrders);
router.get('/:id', authenticate, getOrder);
router.put('/:id/status', authenticate, updateOrderStatus);
router.get('/:id/chat', authenticate, getOrderChat);
router.post('/:id/chat', authenticate, sendOrderMessage);
router.put('/:id/deliver', authenticate, authorize('seller', 'admin'), deliverOrderCredentials);
router.put('/:id/seen', authenticate, markMessagesSeen);
router.get('/:id/assets', authenticate, getOrderDeliverableAssets);
router.get('/:id/download', authenticate, downloadOrderAsset);
router.get('/:id/download/:assetId', authenticate, downloadOrderAsset);

export default router;
