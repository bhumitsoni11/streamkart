import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Product } from '../models/Product';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { DELIVERY_TYPES, DURATION_TYPES } from '../utils/d2c';
import { encryptLicenseKey, hashLicenseKey, maskLicenseKey } from '../utils/crypto';
import { sendError, sendSuccess } from '../utils/response';

// POST /api/assets (Admin only: register Cloudflare R2 asset metadata, no live R2 upload yet)
export const createDigitalAsset = async (req: AuthRequest, res: Response) => {
  try {
    const {
      productId,
      purchaseOptionDuration,
      assetType,
      privateObjectKey,
      originalFilename,
      mimeType,
      fileSize,
      checksum,
      version,
      isActive,
    } = req.body;

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, 'Valid productId is required.', 400);
    }
    if (!assetType || !(DELIVERY_TYPES as readonly string[]).includes(assetType)) {
      return sendError(res, 'Valid assetType (file, license, hosted_link, external_access) is required.', 400);
    }
    if (
      purchaseOptionDuration !== undefined &&
      purchaseOptionDuration !== null &&
      !(DURATION_TYPES as readonly string[]).includes(purchaseOptionDuration)
    ) {
      return sendError(res, 'Invalid purchaseOptionDuration.', 400);
    }

    const product = await Product.findById(productId).select('_id').lean();
    if (!product) {
      return sendError(res, 'Product not found.', 404);
    }

    const asset = await DigitalAsset.create({
      product: productId,
      purchaseOptionDuration: purchaseOptionDuration || null,
      assetType,
      storageProvider: 'cloudflare_r2',
      privateObjectKey: typeof privateObjectKey === 'string' ? privateObjectKey.trim() : '',
      originalFilename: typeof originalFilename === 'string' ? originalFilename.trim() : '',
      mimeType: typeof mimeType === 'string' ? mimeType.trim() : '',
      fileSize: fileSize !== undefined ? Math.max(0, Number(fileSize) || 0) : 0,
      checksum: typeof checksum === 'string' ? checksum.trim() : '',
      version: typeof version === 'string' && version.trim() ? version.trim() : '1.0.0',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      createdBy: req.user._id,
    });

    // Return sanitized metadata without privateObjectKey
    const sanitized = await DigitalAsset.findById(asset._id).lean();
    return sendSuccess(res, sanitized, 'Digital asset metadata created.', 201);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/assets/product/:productId (Admin only)
export const getProductAssetsAdmin = async (req: AuthRequest, res: Response) => {
  try {
    const productId = String(req.params.productId || '');
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, 'Invalid productId.', 400);
    }

    const assets = await DigitalAsset.find({ product: productId })
      .sort({ createdAt: -1 })
      .lean();

    return sendSuccess(res, assets);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// PATCH /api/assets/:id/toggle (Admin only)
export const toggleDigitalAsset = async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid asset ID.', 400);
    }

    const asset = await DigitalAsset.findById(id);
    if (!asset) return sendError(res, 'Digital asset not found.', 404);

    asset.isActive = !asset.isActive;
    await asset.save();

    return sendSuccess(res, asset, 'Asset status updated.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// POST /api/license-keys (Admin only: encrypted key inventory import; never returns or logs plaintext)
export const importLicenseKeys = async (req: AuthRequest, res: Response) => {
  try {
    const { productId, purchaseOptionDuration, keys } = req.body;

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, 'Valid productId is required.', 400);
    }
    if (!Array.isArray(keys) || keys.length === 0) {
      return sendError(res, 'Non-empty keys array is required.', 400);
    }
    if (keys.length > 500) {
      return sendError(res, 'Maximum 500 keys per import batch.', 400);
    }
    if (
      purchaseOptionDuration !== undefined &&
      purchaseOptionDuration !== null &&
      !(DURATION_TYPES as readonly string[]).includes(purchaseOptionDuration)
    ) {
      return sendError(res, 'Invalid purchaseOptionDuration.', 400);
    }

    const product = await Product.findById(productId).select('_id').lean();
    if (!product) {
      return sendError(res, 'Product not found.', 404);
    }

    let insertedCount = 0;
    let duplicateCount = 0;

    for (const rawKey of keys) {
      if (typeof rawKey !== 'string' || !rawKey.trim()) continue;
      const trimmed = rawKey.trim();
      const keyHash = hashLicenseKey(trimmed, productId);
      const encryptedKey = encryptLicenseKey(trimmed);
      const keyLast4 = maskLicenseKey(trimmed);

      try {
        await LicenseKey.create({
          product: productId,
          purchaseOptionDuration: purchaseOptionDuration || null,
          encryptedKey,
          keyHash,
          keyLast4,
          status: 'available',
          createdBy: req.user._id,
        });
        insertedCount++;
      } catch (err: any) {
        if (err?.code === 11000) {
          duplicateCount++;
        } else {
          throw err;
        }
      }
    }

    return sendSuccess(
      res,
      { insertedCount, duplicateCount },
      `Imported ${insertedCount} license keys (${duplicateCount} duplicates skipped).`,
      201
    );
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// GET /api/license-keys/product/:productId (Admin only: masked status summary, never raw keys)
export const getLicenseKeyInventory = async (req: AuthRequest, res: Response) => {
  try {
    const productId = String(req.params.productId || '');
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, 'Invalid productId.', 400);
    }

    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string, 10) || 25));
    const skip = (page - 1) * limit;

    const [keys, counts] = await Promise.all([
      LicenseKey.find({ product: productId })
        .populate('assignedTo', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      LicenseKey.aggregate([
        { $match: { product: new mongoose.Types.ObjectId(productId) } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const summary = counts.reduce((acc: Record<string, number>, row: any) => {
      acc[row._id] = row.count;
      return acc;
    }, {});

    return sendSuccess(res, { keys, summary });
  } catch (error: any) {
    return sendError(res, error.message);
  }
};
