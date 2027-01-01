import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { uploadSingleFile } from '../middleware/upload';
import {
  uploadToR2,
  presignUploadToR2,
  getStorageMetadata,
  deleteFromR2,
} from '../controllers/storage.controller';

const router = Router();

router.post('/upload', authenticate, uploadSingleFile('file'), uploadToR2);
router.post('/presign-upload', authenticate, presignUploadToR2);
router.get('/metadata', authenticate, authorize('admin'), getStorageMetadata);
router.delete('/', authenticate, authorize('admin'), deleteFromR2);

export default router;
