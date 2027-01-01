import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { uploadSingleFile } from '../middleware/upload';
import {
  createDigitalAsset,
  uploadDigitalAsset,
  getDigitalAssetMetadata,
  deleteDigitalAsset,
  getProductAssetsAdmin,
  toggleDigitalAsset,
  importLicenseKeys,
  getLicenseKeyInventory,
} from '../controllers/asset.controller';

export const assetRouter = Router();
assetRouter.use(authenticate, authorize('admin'));
assetRouter.post('/', createDigitalAsset);
assetRouter.post('/upload', uploadSingleFile('file'), uploadDigitalAsset);
assetRouter.get('/product/:productId', getProductAssetsAdmin);
assetRouter.get('/:id/metadata', getDigitalAssetMetadata);
assetRouter.patch('/:id/toggle', toggleDigitalAsset);
assetRouter.delete('/:id', deleteDigitalAsset);

export const licenseKeyRouter = Router();
licenseKeyRouter.use(authenticate, authorize('admin'));
licenseKeyRouter.post('/', importLicenseKeys);
licenseKeyRouter.get('/product/:productId', getLicenseKeyInventory);
