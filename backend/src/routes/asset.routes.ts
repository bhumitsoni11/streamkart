import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import {
  createDigitalAsset,
  getProductAssetsAdmin,
  toggleDigitalAsset,
  importLicenseKeys,
  getLicenseKeyInventory,
} from '../controllers/asset.controller';

export const assetRouter = Router();
assetRouter.use(authenticate, authorize('admin'));
assetRouter.post('/', createDigitalAsset);
assetRouter.get('/product/:productId', getProductAssetsAdmin);
assetRouter.patch('/:id/toggle', toggleDigitalAsset);

export const licenseKeyRouter = Router();
licenseKeyRouter.use(authenticate, authorize('admin'));
licenseKeyRouter.post('/', importLicenseKeys);
licenseKeyRouter.get('/product/:productId', getLicenseKeyInventory);
