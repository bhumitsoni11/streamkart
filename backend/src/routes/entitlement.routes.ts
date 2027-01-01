import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import {
  downloadEntitlementAsset,
  getEntitlementHostedLink,
  getEntitlementLicenseKey,
  getMyEntitlements,
  retryOrderEntitlementFulfilment,
} from '../controllers/delivery.controller';

const router = Router();

router.use(authenticate);

router.get('/me', getMyEntitlements);
router.get('/:id/download', downloadEntitlementAsset);
router.get('/:id/download/:assetId', downloadEntitlementAsset);
router.get('/:id/license', getEntitlementLicenseKey);
router.get('/:id/hosted-link', getEntitlementHostedLink);

router.post('/orders/:orderId/retry', authorize('admin'), retryOrderEntitlementFulfilment);

export default router;
