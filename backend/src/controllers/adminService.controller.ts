import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { ServiceCategory } from '../models/ServiceCategory';
import { Service } from '../models/Service';
import { ENQUIRY_STATUSES, EnquiryStatus, ServiceEnquiry } from '../models/ServiceEnquiry';
import { User } from '../models/User';
import { sendPushNotification } from '../services/notification.service';
import { slugify } from '../utils/d2c';
import { logger } from '../utils/logger';
import { sendError, sendPaginated, sendSuccess } from '../utils/response';
import {
  normalizeStringArray,
  ServiceValidationError,
  validateEnquiryFieldSchema,
  validateProcessSteps,
  validateServiceFaqs,
} from '../utils/serviceValidation';

// ─── SERVICE CATEGORIES (ADMIN) ──────────────────────────────────────────

// GET /api/admin/services/categories
export const getAdminServiceCategories = async (_req: AuthRequest, res: Response) => {
  try {
    const categories = await ServiceCategory.find()
      .sort({ displayOrder: 1, createdAt: -1 })
      .lean();

    const serviceCounts = await Service.aggregate([
      {
        $group: {
          _id: '$category',
          totalServices: { $sum: 1 },
          activeServices: {
            $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] },
          },
        },
      },
    ]);

    const countMap = new Map<string, { totalServices: number; activeServices: number }>(
      serviceCounts.map((row: any) => [
        String(row._id),
        {
          totalServices: Number(row.totalServices || 0),
          activeServices: Number(row.activeServices || 0),
        },
      ])
    );

    const payload = categories.map((cat) => {
      const counts = countMap.get(String(cat._id)) || { totalServices: 0, activeServices: 0 };
      return {
        ...cat,
        ...counts,
      };
    });

    return sendSuccess(res, payload, 'Admin service categories retrieved.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to fetch service categories.', 500);
  }
};

// POST /api/admin/services/categories
export const createServiceCategory = async (req: AuthRequest, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name || name.length < 2) {
      return sendError(res, 'Category name must be at least 2 characters.', 400);
    }

    const baseSlug = slugify(typeof req.body?.slug === 'string' && req.body.slug.trim() ? req.body.slug : name);
    if (!baseSlug) {
      return sendError(res, 'A valid category slug could not be generated.', 400);
    }

    const duplicate = await ServiceCategory.exists({ slug: baseSlug });
    if (duplicate) {
      return sendError(res, `Service category with slug '${baseSlug}' already exists.`, 409);
    }

    const category = await ServiceCategory.create({
      name,
      slug: baseSlug,
      description: typeof req.body?.description === 'string' ? req.body.description.trim() : '',
      icon: typeof req.body?.icon === 'string' ? req.body.icon.trim() : '',
      displayOrder:
        req.body?.displayOrder !== undefined && Number.isFinite(Number(req.body.displayOrder))
          ? Math.max(0, Number(req.body.displayOrder))
          : 0,
      isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : true,
      createdBy: req.user._id,
    });

    return sendSuccess(res, category, 'Service category created.', 201);
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to create service category.', 500);
  }
};

// PUT /api/admin/services/categories/:id
export const updateServiceCategory = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid service category ID.', 400);
    }

    const category = await ServiceCategory.findById(id);
    if (!category) {
      return sendError(res, 'Service category not found.', 404);
    }

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      category.name = req.body.name.trim();
    }

    if (typeof req.body?.slug === 'string' && req.body.slug.trim()) {
      const nextSlug = slugify(req.body.slug);
      if (!nextSlug) {
        return sendError(res, 'Invalid category slug.', 400);
      }
      const conflict = await ServiceCategory.exists({ slug: nextSlug, _id: { $ne: category._id } });
      if (conflict) {
        return sendError(res, `Service category with slug '${nextSlug}' already exists.`, 409);
      }
      category.slug = nextSlug;
    }

    if (req.body?.description !== undefined) {
      category.description = String(req.body.description || '').trim();
    }
    if (req.body?.icon !== undefined) {
      category.icon = String(req.body.icon || '').trim();
    }
    if (req.body?.displayOrder !== undefined && Number.isFinite(Number(req.body.displayOrder))) {
      category.displayOrder = Math.max(0, Number(req.body.displayOrder));
    }
    if (req.body?.isActive !== undefined) {
      category.isActive = Boolean(req.body.isActive);
    }

    await category.save();
    return sendSuccess(res, category, 'Service category updated.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to update service category.', 500);
  }
};

// DELETE /api/admin/services/categories/:id
export const deleteServiceCategory = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid service category ID.', 400);
    }

    const category = await ServiceCategory.findById(id);
    if (!category) {
      return sendError(res, 'Service category not found.', 404);
    }

    const reassignTo =
      typeof req.query.reassignTo === 'string'
        ? req.query.reassignTo.trim()
        : typeof req.body?.reassignTo === 'string'
        ? req.body.reassignTo.trim()
        : '';

    const activeServiceCount = await Service.countDocuments({ category: category._id, isActive: true });

    if (activeServiceCount > 0 && !reassignTo) {
      return sendError(
        res,
        'Cannot delete a category that still has active services. Reassign or deactivate them first.',
        409
      );
    }

    const totalLinkedServices = await Service.countDocuments({ category: category._id });
    if (totalLinkedServices > 0) {
      if (reassignTo) {
        if (!mongoose.Types.ObjectId.isValid(reassignTo) || reassignTo === category._id.toString()) {
          return sendError(res, 'Valid target reassignTo category ID is required.', 400);
        }
        const targetCategory = await ServiceCategory.findById(reassignTo);
        if (!targetCategory) {
          return sendError(res, 'Target reassignment category not found.', 404);
        }
        await Service.updateMany({ category: category._id }, { $set: { category: targetCategory._id } });
      } else {
        // Inactive services exist and no reassignment target supplied — deactivate safely instead of breaking foreign keys
        category.isActive = false;
        await category.save();
        return sendSuccess(
          res,
          { category, deactivated: true },
          'Category deactivated safely to preserve inactive service references.'
        );
      }
    }

    await ServiceCategory.deleteOne({ _id: category._id });
    return sendSuccess(res, { deleted: true, _id: category._id }, 'Service category deleted.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to delete service category.', 500);
  }
};

// ─── SERVICE CATALOGUE CRUD (ADMIN) ──────────────────────────────────────

// GET /api/admin/services
export const getAdminServices = async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (req.query.category && mongoose.Types.ObjectId.isValid(String(req.query.category))) {
      filter.category = req.query.category;
    }
    if (req.query.isActive === 'true') filter.isActive = true;
    else if (req.query.isActive === 'false') filter.isActive = false;

    if (req.query.search) {
      const q = String(req.query.search).trim();
      if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ title: regex }, { slug: regex }, { shortDescription: regex }];
      }
    }

    const [services, total] = await Promise.all([
      Service.find(filter)
        .populate('category', 'name slug isActive')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Service.countDocuments(filter),
    ]);

    return sendPaginated(res, services, page, limit, total);
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to fetch admin services.', 500);
  }
};

// POST /api/admin/services
export const createAdminService = async (req: AuthRequest, res: Response) => {
  try {
    const title = String(req.body?.title || '').trim();
    if (!title || title.length < 2) {
      return sendError(res, 'Service title must be at least 2 characters.', 400);
    }

    const categoryId = String(req.body?.category || '').trim();
    if (!categoryId || !mongoose.Types.ObjectId.isValid(categoryId)) {
      return sendError(res, 'Valid category ID is required.', 400);
    }
    const categoryDoc = await ServiceCategory.findById(categoryId);
    if (!categoryDoc) {
      return sendError(res, 'Referenced service category not found.', 404);
    }

    const baseSlug = slugify(typeof req.body?.slug === 'string' && req.body.slug.trim() ? req.body.slug : title);
    if (!baseSlug) {
      return sendError(res, 'A valid service slug could not be generated.', 400);
    }
    const duplicate = await Service.exists({ slug: baseSlug });
    if (duplicate) {
      return sendError(res, `Service with slug '${baseSlug}' already exists.`, 409);
    }

    const images = normalizeStringArray(req.body?.images, 1000, 12);
    const deliverables = normalizeStringArray(req.body?.deliverables, 300, 30);
    const scopeHighlights = normalizeStringArray(req.body?.scopeHighlights, 300, 30);
    const customerRequirements = normalizeStringArray(req.body?.customerRequirements, 300, 30);
    const processSteps = validateProcessSteps(req.body?.processSteps);
    const enquiryFieldSchema = validateEnquiryFieldSchema(req.body?.enquiryFieldSchema);
    const faqs = validateServiceFaqs(req.body?.faqs);

    const service = await Service.create({
      title,
      slug: baseSlug,
      category: categoryDoc._id,
      shortDescription: typeof req.body?.shortDescription === 'string' ? req.body.shortDescription.trim() : '',
      description: typeof req.body?.description === 'string' ? req.body.description.trim() : '',
      images,
      deliverables,
      scopeHighlights,
      processSteps,
      estimatedTimeline: typeof req.body?.estimatedTimeline === 'string' ? req.body.estimatedTimeline.trim() : '',
      customerRequirements,
      enquiryFieldSchema,
      faqs,
      featured: Boolean(req.body?.featured),
      isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : true,
      createdBy: req.user._id,
    });

    const populated = await Service.findById(service._id).populate('category', 'name slug isActive');
    return sendSuccess(res, populated, 'Service created successfully.', 201);
  } catch (error: any) {
    if (error instanceof ServiceValidationError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error?.message || 'Failed to create service.', 500);
  }
};

// PUT /api/admin/services/:id
export const updateAdminService = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid service ID.', 400);
    }

    const service = await Service.findById(id);
    if (!service) {
      return sendError(res, 'Service not found.', 404);
    }

    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      service.title = req.body.title.trim();
    }

    if (typeof req.body?.slug === 'string' && req.body.slug.trim()) {
      const nextSlug = slugify(req.body.slug);
      if (!nextSlug) return sendError(res, 'Invalid service slug.', 400);
      const conflict = await Service.exists({ slug: nextSlug, _id: { $ne: service._id } });
      if (conflict) {
        return sendError(res, `Service with slug '${nextSlug}' already exists.`, 409);
      }
      service.slug = nextSlug;
    }

    if (req.body?.category !== undefined) {
      const catId = String(req.body.category).trim();
      if (!mongoose.Types.ObjectId.isValid(catId)) {
        return sendError(res, 'Valid category ID is required.', 400);
      }
      const catExists = await ServiceCategory.exists({ _id: catId });
      if (!catExists) return sendError(res, 'Referenced service category not found.', 404);
      service.category = new mongoose.Types.ObjectId(catId);
    }

    if (req.body?.shortDescription !== undefined) {
      service.shortDescription = String(req.body.shortDescription || '').trim();
    }
    if (req.body?.description !== undefined) {
      service.description = String(req.body.description || '').trim();
    }
    if (req.body?.estimatedTimeline !== undefined) {
      service.estimatedTimeline = String(req.body.estimatedTimeline || '').trim();
    }
    if (req.body?.images !== undefined) {
      service.images = normalizeStringArray(req.body.images, 1000, 12);
    }
    if (req.body?.deliverables !== undefined) {
      service.deliverables = normalizeStringArray(req.body.deliverables, 300, 30);
    }
    if (req.body?.scopeHighlights !== undefined) {
      service.scopeHighlights = normalizeStringArray(req.body.scopeHighlights, 300, 30);
    }
    if (req.body?.customerRequirements !== undefined) {
      service.customerRequirements = normalizeStringArray(req.body.customerRequirements, 300, 30);
    }
    if (req.body?.processSteps !== undefined) {
      service.processSteps = validateProcessSteps(req.body.processSteps);
    }
    if (req.body?.enquiryFieldSchema !== undefined) {
      service.enquiryFieldSchema = validateEnquiryFieldSchema(req.body.enquiryFieldSchema);
    }
    if (req.body?.faqs !== undefined) {
      service.faqs = validateServiceFaqs(req.body.faqs);
    }
    if (req.body?.featured !== undefined) {
      service.featured = Boolean(req.body.featured);
    }
    if (req.body?.isActive !== undefined) {
      service.isActive = Boolean(req.body.isActive);
    }

    await service.save();
    const populated = await Service.findById(service._id).populate('category', 'name slug isActive');
    return sendSuccess(res, populated, 'Service updated successfully.');
  } catch (error: any) {
    if (error instanceof ServiceValidationError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error?.message || 'Failed to update service.', 500);
  }
};

// PATCH /api/admin/services/:id/status
export const updateAdminServiceStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid service ID.', 400);
    }

    if (req.body?.isActive === undefined) {
      return sendError(res, 'isActive boolean is required.', 400);
    }

    const service = await Service.findByIdAndUpdate(
      id,
      { $set: { isActive: Boolean(req.body.isActive) } },
      { new: true }
    ).populate('category', 'name slug isActive');

    if (!service) {
      return sendError(res, 'Service not found.', 404);
    }

    return sendSuccess(
      res,
      service,
      service.isActive ? 'Service published.' : 'Service unpublished.'
    );
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to update service status.', 500);
  }
};

// DELETE /api/admin/services/:id
export const deleteAdminService = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid service ID.', 400);
    }

    const service = await Service.findById(id);
    if (!service) {
      return sendError(res, 'Service not found.', 404);
    }

    const hasEnquiries = await ServiceEnquiry.exists({ service: service._id });
    if (hasEnquiries) {
      service.isActive = false;
      await service.save();
      return sendSuccess(
        res,
        { service, deactivated: true },
        'Service has historical enquiries and was safely deactivated instead of deleted.'
      );
    }

    await Service.deleteOne({ _id: service._id });
    return sendSuccess(res, { deleted: true, _id: service._id }, 'Service deleted.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to delete service.', 500);
  }
};

// ─── ENQUIRIES MANAGEMENT (ADMIN TRIAGE) ────────────────────────────────

// GET /api/admin/services/enquiries
export const getAdminServiceEnquiries = async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = {};
    if (req.query.status && (ENQUIRY_STATUSES as readonly string[]).includes(String(req.query.status))) {
      filter.status = String(req.query.status);
    }
    if (req.query.serviceId && mongoose.Types.ObjectId.isValid(String(req.query.serviceId))) {
      filter.service = req.query.serviceId;
    }
    if (req.query.search) {
      const q = String(req.query.search).trim();
      if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [
          { enquiryNumber: regex },
          { projectTitle: regex },
          { serviceTitleSnapshot: regex },
        ];
      }
    }

    const [enquiries, total] = await Promise.all([
      ServiceEnquiry.find(filter)
        .populate('customer', 'name email phone')
        .populate('service', 'title slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ServiceEnquiry.countDocuments(filter),
    ]);

    return sendPaginated(res, enquiries, page, limit, total);
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to load service enquiries.', 500);
  }
};

// GET /api/admin/services/enquiries/:id
export const getAdminServiceEnquiryDetail = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid enquiry ID.', 400);
    }

    const enquiry = await ServiceEnquiry.findById(id)
      .populate('customer', 'name email phone')
      .populate('service', 'title slug enquiryFieldSchema')
      .lean();

    if (!enquiry) {
      return sendError(res, 'Service enquiry not found.', 404);
    }

    return sendSuccess(res, enquiry, 'Enquiry details retrieved.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to load enquiry details.', 500);
  }
};

// PATCH /api/admin/services/enquiries/:id/status
export const updateAdminServiceEnquiryStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid enquiry ID.', 400);
    }

    const nextStatus = String(req.body?.status || '').trim() as EnquiryStatus;
    if (!(ENQUIRY_STATUSES as readonly string[]).includes(nextStatus)) {
      return sendError(res, 'Invalid enquiry status.', 400);
    }

    const enquiry = await ServiceEnquiry.findById(id);
    if (!enquiry) {
      return sendError(res, 'Service enquiry not found.', 404);
    }

    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 1000) : '';
    const prevStatus = enquiry.status;

    enquiry.status = nextStatus;
    if (req.body?.adminNotes !== undefined) {
      enquiry.adminNotes = String(req.body.adminNotes || '').trim().slice(0, 4000);
    }
    enquiry.statusHistory.push({
      status: nextStatus,
      ...(note ? { note } : {}),
      changedBy: req.user._id,
      changedAt: new Date(),
    });

    await enquiry.save();

    if (prevStatus !== nextStatus && ['under_review', 'info_requested', 'closed'].includes(nextStatus)) {
      const statusLabel = nextStatus.replace('_', ' ');
      try {
        await sendPushNotification(
          enquiry.customer.toString(),
          'Enquiry Status Updated',
          `Your enquiry ${enquiry.enquiryNumber} (${enquiry.projectTitle}) is now marked as ${statusLabel}.${
            note ? ` Note: ${note}` : ''
          }`,
          'service',
          `/dashboard/services/enquiries/${enquiry._id}`,
          { eventKey: `enquiry_status_${enquiry._id}_${nextStatus}` }
        );
      } catch (notifErr: any) {
        logger.warn('Failed to send enquiry status notification:', notifErr?.message || notifErr);
      }
    }

    const updated = await ServiceEnquiry.findById(enquiry._id)
      .populate('customer', 'name email phone')
      .populate('service', 'title slug')
      .lean();

    return sendSuccess(res, updated, 'Enquiry status updated.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to update enquiry status.', 500);
  }
};

// Re-export User if admin notifications need manual lookup later
export { User };
