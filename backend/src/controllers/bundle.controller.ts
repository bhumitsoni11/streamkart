import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Bundle } from '../models/Bundle';
import { Product } from '../models/Product';
import { sendSuccess, sendError, sendPaginated } from '../utils/response';
import { Cache } from '../utils/cache';
import { DURATION_TYPES, DurationType, slugify } from '../utils/d2c';

// GET /api/bundles/seller
export const getSellerBundles = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 12;
    const skip = (page - 1) * limit;

    const filter: any = { seller: req.user._id };

    if (req.query.search) {
      filter.$text = { $search: req.query.search as string };
    }

    const sort: any = {};
    if (req.query.sort === 'price_asc') sort.bundlePrice = 1;
    else if (req.query.sort === 'price_desc') sort.bundlePrice = -1;
    else sort.createdAt = -1;

    const [bundles, total] = await Promise.all([
      Bundle.find(filter)
        .populate('products.masterProduct', 'name imageUrl')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Bundle.countDocuments(filter),
    ]);

    return sendPaginated(res, bundles, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/bundles/admin
export const getAdminBundles = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 12;
    const skip = (page - 1) * limit;

    const filter: any = {};

    if (req.query.search) {
      filter.$text = { $search: req.query.search as string };
    }
    
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const sort: any = { createdAt: -1 };

    const [bundles, total] = await Promise.all([
      Bundle.find(filter)
        .populate('seller', 'name email avatar role isVerified verificationSource')
        .populate('products.masterProduct', 'name imageUrl')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Bundle.countDocuments(filter),
    ]);

    return sendPaginated(res, bundles, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/bundles
export const getBundles = async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 12;
    const skip = (page - 1) * limit;

    const filter: any = { status: 'active', visibility: 'public' };

    if (req.query.category) {
      const categories = (req.query.category as string).split(',');
      filter.category = { $in: categories };
    }
    if (req.query.duration) {
      const durations = (req.query.duration as string).split(',').map(d => {
        const base = d.trim().replace(/s$/, ''); // remove trailing 's' if any
        return new RegExp(`^${base}s?$`, 'i');
      });
      filter.duration = { $in: durations };
    }
    if (req.query.search) {
      filter.$text = { $search: req.query.search as string };
    }
    if (req.query.minPrice || req.query.maxPrice) {
      filter.bundlePrice = {};
      if (req.query.minPrice) filter.bundlePrice.$gte = parseFloat(req.query.minPrice as string);
      if (req.query.maxPrice) filter.bundlePrice.$lte = parseFloat(req.query.maxPrice as string);
    }
    if (req.query.minRating) {
      filter.ratings = { $gte: parseFloat(req.query.minRating as string) };
    }
    if (req.query.seller) {
      filter.seller = req.query.seller;
    }

    const sort: any = {};
    if (req.query.sort === 'price_asc') sort.bundlePrice = 1;
    else if (req.query.sort === 'price_desc') sort.bundlePrice = -1;
    else if (req.query.sort === 'rating') sort.ratings = -1;
    else sort.createdAt = -1;

    const cacheKey = `bundles_${JSON.stringify(req.query)}`;
    let cachedData = Cache.get(cacheKey);

    if (cachedData) {
      return sendPaginated(res, cachedData.bundles, page, limit, cachedData.total);
    }

    const [bundles, total] = await Promise.all([
      Bundle.find(filter)
        .populate('seller', 'name avatar email role isVerified verificationSource')
        .populate('products.masterProduct', 'name imageUrl')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Bundle.countDocuments(filter),
    ]);

    Cache.set(cacheKey, { bundles, total }, 300); // Cache for 5 minutes

    return sendPaginated(res, bundles, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/bundles/:id
export const getBundle = async (req: Request, res: Response) => {
  try {
    const bundle = await Bundle.findById(req.params.id)
      .populate('seller', 'name avatar email role isVerified verificationSource')
      .populate('products.masterProduct', 'name imageUrl')
      .lean();
      
    if (!bundle) return sendError(res, 'Bundle not found.', 404);

    return sendSuccess(res, bundle);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// Validates D2C bundle composition and computes authoritative originalPrice per duration server-side
const validateD2CBundleComposition = async (
  includedProductsInput: unknown,
  purchaseOptionsInput: unknown
) => {
  if (!Array.isArray(includedProductsInput) || includedProductsInput.length < 2) {
    throw new Error('A D2C bundle must include at least 2 active StreamKart products.');
  }

  const productIds = includedProductsInput.map((entry: any) =>
    typeof entry === 'string' ? entry : entry?.product?.toString()
  );

  if (productIds.some((id) => !id || !mongoose.Types.ObjectId.isValid(id))) {
    throw new Error('All included products must have valid product IDs.');
  }
  if (new Set(productIds).size !== productIds.length) {
    throw new Error('Duplicate products are not allowed within the same bundle.');
  }

  const dbProducts = await Product.find({
    _id: { $in: productIds },
    status: 'active',
    isLegacy: { $ne: true },
  }).lean();

  if (dbProducts.length !== productIds.length) {
    throw new Error('Bundles can only include active StreamKart-owned D2C products.');
  }

  const productMap = new Map(dbProducts.map((p) => [p._id.toString(), p]));
  const normalizedIncluded = productIds.map((id) => ({
    product: new mongoose.Types.ObjectId(id),
    titleSnapshot: productMap.get(id)!.title,
  }));

  if (!Array.isArray(purchaseOptionsInput) || purchaseOptionsInput.length === 0) {
    throw new Error('At least one bundle-wide purchaseOption (1_week, 1_month, lifetime) is required.');
  }

  const seenDurations = new Set<string>();
  const normalizedOptions: Array<{
    durationType: DurationType;
    price: number;
    originalPrice: number;
    enabled: boolean;
  }> = [];

  for (const rawOpt of purchaseOptionsInput) {
    if (!rawOpt || typeof rawOpt !== 'object') {
      throw new Error('Invalid bundle purchase option.');
    }
    const opt = rawOpt as Record<string, unknown>;
    if (!(DURATION_TYPES as readonly string[]).includes(String(opt.durationType))) {
      throw new Error(`Invalid bundle durationType: ${String(opt.durationType)}.`);
    }
    const durationType = opt.durationType as DurationType;
    if (seenDurations.has(durationType)) {
      throw new Error(`Duplicate bundle durationType: ${durationType}.`);
    }
    seenDurations.add(durationType);

    const enabled = opt.enabled !== undefined ? Boolean(opt.enabled) : true;
    const bundlePrice = Number(opt.price);
    if (!Number.isFinite(bundlePrice) || bundlePrice < 0) {
      throw new Error(`Invalid price for bundle duration ${durationType}.`);
    }

    // Sum authoritative originalPrice from included products for this exact duration
    let computedOriginalSum = 0;
    for (const p of dbProducts) {
      const matchedOpt = (p.purchaseOptions || []).find(
        (po: any) => po.durationType === durationType && po.enabled
      );
      if (enabled && (!matchedOpt && (p.purchaseOptions || []).length > 0)) {
        throw new Error(
          `Product '${p.title}' does not have an enabled '${durationType}' purchase option for this bundle.`
        );
      }
      computedOriginalSum += matchedOpt ? Number(matchedOpt.price) : Number(p.price || 0);
    }

    computedOriginalSum = Number(computedOriginalSum.toFixed(2));
    if (bundlePrice > computedOriginalSum) {
      throw new Error(
        `Bundle price (₹${bundlePrice}) for '${durationType}' cannot exceed combined product value (₹${computedOriginalSum}).`
      );
    }

    normalizedOptions.push({
      durationType,
      price: bundlePrice,
      originalPrice: computedOriginalSum,
      enabled,
    });
  }

  return { normalizedIncluded, normalizedOptions };
};

// POST /api/bundles
export const createBundle = async (req: AuthRequest, res: Response) => {
  try {
    const {
      title,
      slug,
      description,
      category,
      images,
      thumbnail,
      bannerImage,
      tags,
      visibility,
      enabled,
      includedProducts,
      purchaseOptions,
      products,
      bundlePrice,
      originalPrice,
      duration,
    } = req.body;

    // D2C StreamKart-owned Bundle path (Admin-only)
    if (includedProducts !== undefined) {
      if (req.user.role !== 'admin') {
        return sendError(res, 'Only StreamKart administrators can create D2C bundles.', 403);
      }

      let normalizedIncluded;
      let normalizedOptions;
      try {
        ({ normalizedIncluded, normalizedOptions } = await validateD2CBundleComposition(
          includedProducts,
          purchaseOptions
        ));
      } catch (valErr: any) {
        return sendError(res, valErr.message, 400);
      }

      const enabledOpts = normalizedOptions.filter((o) => o.enabled);
      const pool = enabledOpts.length > 0 ? enabledOpts : normalizedOptions;
      const lowest = pool.reduce((min, cur) => (cur.price < min.price ? cur : min), pool[0]);

      const rawSlug = slugify(typeof slug === 'string' && slug.trim() ? slug : title);
      const existingSlug = rawSlug ? await Bundle.exists({ slug: rawSlug }) : null;
      const finalSlug = rawSlug
        ? existingSlug
          ? `${rawSlug}-${Date.now().toString(36)}`
          : rawSlug
        : undefined;

      const bundle = await Bundle.create({
        title,
        ...(finalSlug ? { slug: finalSlug } : {}),
        description: typeof description === 'string' ? description : '',
        category: category || 'bundles',
        images: Array.isArray(images) ? images : [],
        thumbnail: typeof thumbnail === 'string' ? thumbnail : Array.isArray(images) && images[0] ? String(images[0]) : '',
        bannerImage: typeof bannerImage === 'string' ? bannerImage : '',
        tags: Array.isArray(tags) ? tags : [],
        visibility: visibility === 'hidden' ? 'hidden' : 'public',
        enabled: enabled !== undefined ? Boolean(enabled) : true,
        includedProducts: normalizedIncluded,
        purchaseOptions: normalizedOptions,
        bundlePrice: lowest.price,
        originalPrice: lowest.originalPrice,
        createdBy: req.user._id,
        status: 'active',
        isLegacy: false,
      });

      Cache.invalidatePrefix('bundles_');
      Cache.invalidate('public_stats');
      return sendSuccess(res, bundle, 'D2C Bundle created.', 201);
    }

    // Legacy bundle creation compatibility
    if (!products || products.length < 2) {
      return sendError(res, 'A bundle must contain at least 2 products', 400);
    }

    const bundle = await Bundle.create({
      title,
      description,
      category,
      thumbnail,
      bannerImage,
      tags,
      visibility,
      products,
      bundlePrice,
      originalPrice,
      duration,
      seller: req.user._id,
      createdBy: req.user._id,
      status: 'active',
      isLegacy: true,
    });

    Cache.invalidatePrefix('bundles_');
    Cache.invalidate('public_stats');
    return sendSuccess(res, bundle, 'Bundle created.', 201);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// PUT /api/bundles/:id
export const updateBundle = async (req: AuthRequest, res: Response) => {
  try {
    const bundle = await Bundle.findById(req.params.id);
    if (!bundle) return sendError(res, 'Bundle not found.', 404);

    const isOwner = bundle.seller && bundle.seller.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized to update this bundle.', 403);
    }

    const updateData: Record<string, any> = {};
    const allowedFields = [
      'title',
      'description',
      'category',
      'images',
      'thumbnail',
      'bannerImage',
      'tags',
      'visibility',
      'enabled',
      'duration',
    ];
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    if (req.user.role === 'admin' && req.body.status !== undefined) {
      if (!['draft', 'active', 'inactive', 'pending'].includes(req.body.status)) {
        return sendError(res, 'Invalid bundle status.', 400);
      }
      updateData.status = req.body.status;
    }

    if (req.body.includedProducts !== undefined || req.body.purchaseOptions !== undefined) {
      if (req.user.role !== 'admin') {
        return sendError(res, 'Only StreamKart administrators can modify D2C bundle composition.', 403);
      }
      try {
        const nextIncluded = req.body.includedProducts ?? bundle.includedProducts;
        const nextOptions = req.body.purchaseOptions ?? bundle.purchaseOptions;
        const { normalizedIncluded, normalizedOptions } = await validateD2CBundleComposition(
          nextIncluded,
          nextOptions
        );
        updateData.includedProducts = normalizedIncluded;
        updateData.purchaseOptions = normalizedOptions;
        const enabledOpts = normalizedOptions.filter((o) => o.enabled);
        const pool = enabledOpts.length > 0 ? enabledOpts : normalizedOptions;
        const lowest = pool.reduce((min, cur) => (cur.price < min.price ? cur : min), pool[0]);
        updateData.bundlePrice = lowest.price;
        updateData.originalPrice = lowest.originalPrice;
      } catch (valErr: any) {
        return sendError(res, valErr.message, 400);
      }
    }

    const updatedBundle = await Bundle.findByIdAndUpdate(
      req.params.id,
      { $set: updateData },
      { new: true, runValidators: true }
    );
    Cache.invalidatePrefix('bundles_');
    Cache.invalidate('public_stats');
    return sendSuccess(res, updatedBundle);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// DELETE /api/bundles/:id
export const deleteBundle = async (req: AuthRequest, res: Response) => {
  try {
    const bundle = await Bundle.findById(req.params.id);
    if (!bundle) return sendError(res, 'Bundle not found.', 404);

    const isOwner = bundle.seller && bundle.seller.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized to delete this bundle.', 403);
    }

    await bundle.deleteOne();
    Cache.invalidatePrefix('bundles_');
    Cache.invalidate('public_stats');
    return sendSuccess(res, { message: 'Bundle deleted successfully' });
  } catch (error: any) {
    return sendError(res, error.message);
  }
};
