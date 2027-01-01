import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ServiceCategory } from '../models/ServiceCategory';
import { Service } from '../models/Service';
import { sendError, sendPaginated, sendSuccess } from '../utils/response';

// GET /api/services/categories
export const getPublicServiceCategories = async (_req: Request, res: Response) => {
  try {
    const categories = await ServiceCategory.find({ isActive: true })
      .sort({ displayOrder: 1, name: 1 })
      .lean();

    const activeServiceCounts = await Service.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);

    const countMap = new Map<string, number>(
      activeServiceCounts.map((row: any) => [String(row._id), Number(row.count || 0)])
    );

    const payload = categories.map((cat) => ({
      ...cat,
      activeServiceCount: countMap.get(String(cat._id)) || 0,
    }));

    return sendSuccess(res, payload, 'Active service categories retrieved.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to load service categories.', 500);
  }
};

// GET /api/services
export const getPublicServices = async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '12'), 10) || 12));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = { isActive: true };

    // Filter out services whose parent category was deactivated
    const activeCatDocs = await ServiceCategory.find({ isActive: true }).select('_id slug').lean();
    const activeCatIds = activeCatDocs.map((c) => c._id);

    if (req.query.category) {
      const rawCat = String(req.query.category).trim();
      if (mongoose.Types.ObjectId.isValid(rawCat)) {
        const isCatActive = activeCatIds.some((id) => id.toString() === rawCat);
        filter.category = isCatActive ? new mongoose.Types.ObjectId(rawCat) : new mongoose.Types.ObjectId();
      } else {
        const matchedCat = activeCatDocs.find((c) => c.slug === rawCat.toLowerCase());
        filter.category = matchedCat ? matchedCat._id : new mongoose.Types.ObjectId();
      }
    } else {
      filter.category = { $in: activeCatIds };
    }

    if (req.query.featured === 'true') {
      filter.featured = true;
    }

    if (req.query.search) {
      const q = String(req.query.search).trim();
      if (q) {
        const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        filter.$or = [{ title: regex }, { shortDescription: regex }, { description: regex }];
      }
    }

    const [services, total] = await Promise.all([
      Service.find(filter)
        .populate('category', 'name slug description icon')
        .sort({ featured: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Service.countDocuments(filter),
    ]);

    return sendPaginated(res, services, page, limit, total);
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to load services.', 500);
  }
};

// GET /api/services/:idOrSlug
export const getPublicServiceDetail = async (req: Request, res: Response) => {
  try {
    const raw = String(req.params.idOrSlug || '').trim();
    if (!raw) {
      return sendError(res, 'Service identifier is required.', 400);
    }

    const query: Record<string, any> = mongoose.Types.ObjectId.isValid(raw)
      ? { _id: raw, isActive: true }
      : { slug: raw.toLowerCase(), isActive: true };

    const service = await Service.findOne(query)
      .populate('category', 'name slug description icon isActive')
      .lean();

    if (!service || !service.category || (service.category as any).isActive === false) {
      return sendError(res, 'Service not found or unavailable.', 404);
    }

    return sendSuccess(res, service, 'Service retrieved successfully.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to retrieve service.', 500);
  }
};
