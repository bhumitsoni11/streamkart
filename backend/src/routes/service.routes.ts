import { Router } from 'express';
import {
  getPublicServiceCategories,
  getPublicServiceDetail,
  getPublicServices,
} from '../controllers/service.controller';

const router = Router();

// Note: /categories must come before /:idOrSlug
router.get('/categories', getPublicServiceCategories);
router.get('/', getPublicServices);
router.get('/:idOrSlug', getPublicServiceDetail);

export default router;
