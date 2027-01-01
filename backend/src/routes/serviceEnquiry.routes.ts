import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { uploadSingleFile } from '../middleware/upload';
import {
  createServiceEnquiry,
  getMyServiceEnquiries,
  getMyServiceEnquiryDetail,
  getServiceEnquiryAttachmentDownloadUrl,
  uploadServiceEnquiryAttachment,
} from '../controllers/serviceEnquiry.controller';

const router = Router();

router.use(authenticate);

router.post('/', createServiceEnquiry);
router.get('/me', getMyServiceEnquiries);
router.get('/:id', getMyServiceEnquiryDetail);
router.post('/:id/attachments', uploadSingleFile('file'), uploadServiceEnquiryAttachment);
router.get('/:id/attachments/:attachmentId/download', getServiceEnquiryAttachmentDownloadUrl);

export default router;
