import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { Product } from '../models/Product';
import { MasterProduct } from '../models/MasterProduct';
import { sendSuccess, sendError, sendPaginated } from '../utils/response';
import { Cache } from '../utils/cache';
import { slugify, validatePurchaseOptions } from '../utils/d2c';

// GET /api/products
export const getProducts = async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string, 10) || 12));
    const skip = (page - 1) * limit;

    const filter: any = { status: 'active' };

    if (req.query.category) {
      const categories = (req.query.category as string).split(',').map((c) => c.trim()).filter(Boolean);
      filter.category = { $in: categories };
    }
    if (req.query.featured === 'true') {
      filter.featured = true;
    }
    if (req.query.duration) {
      const rawDurations = (req.query.duration as string).split(',').map((d) => d.trim()).filter(Boolean);
      const regexDurations = rawDurations.map((d) => {
        const escaped = d.replace(/s$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`^${escaped}s?$`, 'i');
      });
      filter.$or = [
        { duration: { $in: regexDurations } },
        { purchaseOptions: { $elemMatch: { durationType: { $in: rawDurations }, enabled: true } } },
      ];
    }
    if (req.query.search) {
      filter.$text = { $search: req.query.search as string };
    }
    if (req.query.minPrice || req.query.maxPrice) {
      filter.price = {};
      if (req.query.minPrice) filter.price.$gte = parseFloat(req.query.minPrice as string);
      if (req.query.maxPrice) filter.price.$lte = parseFloat(req.query.maxPrice as string);
    }
    if (req.query.minRating) {
      filter.ratings = { $gte: parseFloat(req.query.minRating as string) };
    }

    const sort: any = {};
    if (req.query.sort === 'price_asc') sort.price = 1;
    else if (req.query.sort === 'price_desc') sort.price = -1;
    else if (req.query.sort === 'rating') {
      sort.ratings = -1;
      sort.createdAt = -1;
    } else if (req.query.sort === 'oldest') {
      sort.createdAt = 1;
    } else {
      // Default: Newest first (newest createdAt, then newest _id)
      sort.createdAt = -1;
      sort._id = -1;
    }

    const cacheKey = `products_${JSON.stringify(req.query)}`;
    let cachedData = Cache.get(cacheKey);

    if (cachedData) {
      return sendPaginated(res, cachedData.products, page, limit, cachedData.total);
    }

    const [products, total] = await Promise.all([
      Product.find(filter).populate('seller', 'name avatar email role isVerified verificationSource').sort(sort).skip(skip).limit(limit).lean(),
      Product.countDocuments(filter),
    ]);

    Cache.set(cacheKey, { products, total }, 300); // Cache for 5 minutes (300 seconds)

    return sendPaginated(res, products, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/products/:id
export const getProduct = async (req: Request, res: Response) => {
  try {
    const product = await Product.findById(req.params.id).populate('seller', 'name avatar email role isVerified verificationSource').lean();
    if (!product) return sendError(res, 'Product not found.', 404);

    if (product.seller) {
      const sellerId = (product.seller as any)._id.toString();
      const cacheKey = `vendor_stats_${sellerId}`;
      let vendorStats = Cache.get(cacheKey);

      if (!vendorStats) {
        const stats = await Product.aggregate([
          { $match: { seller: (product.seller as any)._id } },
          { $group: { _id: null, totalSales: { $sum: '$totalSales' }, avgRating: { $avg: '$ratings' } } }
        ]);
        
        vendorStats = {
          totalSales: stats[0]?.totalSales || 0,
          ratings: stats[0]?.avgRating || 0
        };
        Cache.set(cacheKey, vendorStats, 300); // 5 mins
      }

      (product.seller as any).totalSales = vendorStats.totalSales;
      (product.seller as any).ratings = vendorStats.ratings;
    }

    return sendSuccess(res, product);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// POST /api/products
export const createProduct = async (req: AuthRequest, res: Response) => {
  try {
    const {
      category,
      price,
      originalPrice,
      features,
      duration,
      masterProductId,
      planName,
      deviceLoginCount,
      deviceLoginType,
      shortDescription,
      tags,
      images,
      featured,
      status,
      slug,
      purchaseOptions,
    } = req.body;
    let { title, description, logo } = req.body;

    // D2C Product creation path (Admin-only)
    if (purchaseOptions !== undefined) {
      if (req.user.role !== 'admin') {
        return sendError(res, 'Only StreamKart administrators can create D2C digital products.', 403);
      }

      let normalizedOptions;
      try {
        normalizedOptions = validatePurchaseOptions(purchaseOptions);
      } catch (valErr: any) {
        return sendError(res, valErr.message, 400);
      }

      const enabledOptions = normalizedOptions.filter((o) => o.enabled);
      const pricePool = enabledOptions.length > 0 ? enabledOptions : normalizedOptions;
      const lowestOption = pricePool.reduce((min, cur) => (cur.price < min.price ? cur : min), pricePool[0]);

      const rawSlug = slugify(typeof slug === 'string' && slug.trim() ? slug : title);
      const existingSlug = rawSlug ? await Product.exists({ slug: rawSlug }) : null;
      const finalSlug = rawSlug
        ? existingSlug
          ? `${rawSlug}-${Date.now().toString(36)}`
          : rawSlug
        : undefined;

      const allowedStatus = ['draft', 'active', 'inactive'].includes(status) ? status : 'active';

      const product = await Product.create({
        title,
        ...(finalSlug ? { slug: finalSlug } : {}),
        description: typeof description === 'string' ? description : '',
        shortDescription: typeof shortDescription === 'string' ? shortDescription : '',
        category,
        tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [],
        images: Array.isArray(images) ? images.map((img) => String(img).trim()).filter(Boolean) : [],
        logo: typeof logo === 'string' ? logo : Array.isArray(images) && images[0] ? String(images[0]) : '',
        featured: Boolean(featured),
        features: Array.isArray(features) ? features : [],
        purchaseOptions: normalizedOptions,
        price: lowestOption.price,
        ...(lowestOption.originalPrice !== undefined ? { originalPrice: lowestOption.originalPrice } : {}),
        status: allowedStatus,
        createdBy: req.user._id,
        isLegacy: false,
      });

      Cache.invalidatePrefix('products_');
      Cache.invalidatePrefix('admin_products_');
      Cache.invalidate('public_stats');
      return sendSuccess(res, product, 'D2C product created successfully.', 201);
    }

    // Legacy product creation fallback
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return sendError(res, 'Valid price is required.', 400);
    }

    if (masterProductId) {
      const masterProduct = await MasterProduct.findById(masterProductId);
      if (masterProduct && masterProduct.status === 'active') {
        title = masterProduct.name;
        logo = masterProduct.imageUrl;
      } else {
        return sendError(res, 'Invalid or inactive Master Product.', 400);
      }
    }

    const product = await Product.create({
      title,
      description,
      category,
      logo,
      price: numericPrice,
      originalPrice,
      features,
      duration,
      planName,
      deviceLoginCount,
      deviceLoginType,
      masterProduct: masterProductId || undefined,
      seller: req.user._id,
      createdBy: req.user._id,
      status: 'active',
      isLegacy: true,
    });

    Cache.invalidatePrefix('products_');
    Cache.invalidatePrefix('admin_products_');
    Cache.invalidate('public_stats');
    return sendSuccess(res, product, 'Product created and is now live.', 201);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// PUT /api/products/:id
export const updateProduct = async (req: AuthRequest, res: Response) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return sendError(res, 'Product not found.', 404);

    const isOwner = product.seller && product.seller.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized.', 403);
    }

    // Whitelist updatable fields to prevent mass assignment
    const allowedFields = [
      'title',
      'description',
      'shortDescription',
      'category',
      'tags',
      'images',
      'logo',
      'featured',
      'features',
      'duration',
      'planName',
      'deviceLoginCount',
      'deviceLoginType',
    ];

    const updateData: Record<string, any> = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    }

    if (req.user.role === 'admin' && req.body.status !== undefined) {
      if (!['draft', 'active', 'inactive', 'pending'].includes(req.body.status)) {
        return sendError(res, 'Invalid product status.', 400);
      }
      updateData.status = req.body.status;
    }

    if (req.user.role === 'admin' && req.body.slug !== undefined && typeof req.body.slug === 'string') {
      const normalizedSlug = slugify(req.body.slug);
      if (normalizedSlug) {
        updateData.slug = normalizedSlug;
      }
    }

    if (req.body.purchaseOptions !== undefined) {
      if (req.user.role !== 'admin') {
        return sendError(res, 'Only StreamKart administrators can manage D2C purchase options.', 403);
      }
      try {
        const normalizedOptions = validatePurchaseOptions(req.body.purchaseOptions);
        updateData.purchaseOptions = normalizedOptions;
        const enabledOptions = normalizedOptions.filter((o) => o.enabled);
        const pricePool = enabledOptions.length > 0 ? enabledOptions : normalizedOptions;
        const lowestOption = pricePool.reduce((min, cur) => (cur.price < min.price ? cur : min), pricePool[0]);
        updateData.price = lowestOption.price;
        updateData.originalPrice = lowestOption.originalPrice;
      } catch (valErr: any) {
        return sendError(res, valErr.message, 400);
      }
    } else if (req.body.price !== undefined) {
      const numericPrice = Number(req.body.price);
      if (!Number.isFinite(numericPrice) || numericPrice < 0) {
        return sendError(res, 'Invalid price.', 400);
      }
      updateData.price = numericPrice;
      if (req.body.originalPrice !== undefined) {
        updateData.originalPrice = Number(req.body.originalPrice);
      }
    }

    if (req.body.masterProductId) {
      const masterProduct = await MasterProduct.findById(req.body.masterProductId);
      if (masterProduct && masterProduct.status === 'active') {
        updateData.title = masterProduct.name;
        updateData.logo = masterProduct.imageUrl;
        updateData.masterProduct = req.body.masterProductId;
      } else {
        return sendError(res, 'Invalid or inactive Master Product.', 400);
      }
    }

    const updated = await Product.findByIdAndUpdate(req.params.id, { $set: updateData }, {
      new: true,
      runValidators: true,
    });

    Cache.invalidatePrefix('products_');
    Cache.invalidatePrefix('admin_products_');
    Cache.invalidate('public_stats');
    return sendSuccess(res, updated, 'Product updated.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// DELETE /api/products/:id
export const deleteProduct = async (req: AuthRequest, res: Response) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return sendError(res, 'Product not found.', 404);

    const isOwner = product.seller && product.seller.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized.', 403);
    }

    await Product.findByIdAndDelete(req.params.id);
    Cache.invalidatePrefix('products_');
    Cache.invalidatePrefix('admin_products_');
    Cache.invalidate('public_stats');
    return sendSuccess(res, null, 'Product deleted.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/products/seller/me
export const getSellerProducts = async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 12;
    const skip = (page - 1) * limit;

    const [products, total] = await Promise.all([
      Product.find({ seller: req.user._id }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Product.countDocuments({ seller: req.user._id }),
    ]);

    return sendPaginated(res, products, page, limit, total);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};
