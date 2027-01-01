import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import {
  createAdminService,
  createServiceCategory,
  deleteAdminService,
  deleteServiceCategory,
  getAdminServiceCategories,
  getAdminServiceEnquiries,
  getAdminServiceEnquiryDetail,
  getAdminServices,
  updateAdminService,
  updateAdminServiceEnquiryStatus,
  updateAdminServiceStatus,
  updateServiceCategory,
} from '../controllers/adminService.controller';

const router = Router();

router.use(authenticate, authorize('admin'));

// Service Categories
router.get('/categories', getAdminServiceCategories);
router.post('/categories', createServiceCategory);
router.put('/categories/:id', updateServiceCategory);
router.delete('/categories/:id', deleteServiceCategory);

// Enquiries Triage (must stay before /:id)
router.get('/enquiries', getAdminServiceEnquiries);
router.get('/enquiries/:id', getAdminServiceEnquiryDetail);
router.patch('/enquiries/:id/status', updateAdminServiceEnquiryStatus);

// Service Catalogue
router.get('/', getAdminServices);
router.post('/', createAdminService);
router.put('/:id', updateAdminService);
router.patch('/:id/status', updateAdminServiceStatus);
router.delete('/:id', deleteAdminService);

export default router;
