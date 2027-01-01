import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Product } from '../models/Product';
import { Bundle } from '../models/Bundle';
import { DigitalAsset } from '../models/DigitalAsset';
import { LicenseKey } from '../models/LicenseKey';
import { DELIVERY_TYPES, DURATION_TYPES } from '../utils/d2c';
import { encryptLicenseKey, hashLicenseKey, maskLicenseKey } from '../utils/crypto';
import {
  FileValidationError,
  validateObjectKey,
  validateSafeExternalUrl,
} from '../utils/fileValidation';
import { deleteFile, getFileMetadata, R2StorageError, uploadFile } from '../services/r2.service';
import { sendError, sendSuccess } from '../utils/response';

// POST /api/assets (Admin only: register Cloudflare R2 asset metadata after presigned upload or external reference)
export const createDigitalAsset = async (req: AuthRequest, res: Response) => {
  try {
    const {
      productId,
      bundleId,
      purchaseOptionDuration,
      assetType,
      privateObjectKey,
      externalUrl,
      privateExternalUrl,
      accessInstructions,
      originalFilename,
      mimeType,
      fileSize,
      checksum,
      version,
      isActive,
    } = req.body;

    if (!productId && !bundleId) {
      return sendError(res, 'Valid productId or bundleId is required.', 400);
    }
    if (productId && !mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, 'Valid productId is required.', 400);
    }
    if (bundleId && !mongoose.Types.ObjectId.isValid(bundleId)) {
      return sendError(res, 'Valid bundleId is required.', 400);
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

    if (productId) {
      const product = await Product.findById(productId).select('_id').lean();
      if (!product) return sendError(res, 'Product not found.', 404);
    }
    if (bundleId) {
      const bundle = await Bundle.findById(bundleId).select('_id').lean();
      if (!bundle) return sendError(res, 'Bundle not found.', 404);
    }

    const safeKey =
      typeof privateObjectKey === 'string' && privateObjectKey.trim()
        ? validateObjectKey(privateObjectKey)
        : '';

    const rawExternal = privateExternalUrl ?? externalUrl;
    let safeExternalUrl = '';
    if (assetType === 'hosted_link' || assetType === 'external_access') {
      if (rawExternal !== undefined && rawExternal !== null && String(rawExternal).trim() !== '') {
        safeExternalUrl = validateSafeExternalUrl(rawExternal);
      } else if (assetType === 'hosted_link') {
        return sendError(res, 'HTTPS externalUrl is required for hosted_link assets.', 400);
      }
    }

    const asset = await DigitalAsset.create({
      ...(productId ? { product: productId } : {}),
      ...(bundleId ? { bundle: bundleId } : {}),
      purchaseOptionDuration: purchaseOptionDuration || null,
      assetType,
      storageProvider: 'cloudflare_r2',
      privateObjectKey: safeKey,
      ...(safeExternalUrl ? { privateExternalUrl: safeExternalUrl } : {}),
      ...(typeof accessInstructions === 'string' && accessInstructions.trim()
        ? { accessInstructions: accessInstructions.trim().slice(0, 1000) }
        : {}),
      originalFilename: typeof originalFilename === 'string' ? originalFilename.trim() : '',
      mimeType: typeof mimeType === 'string' ? mimeType.trim() : '',
      fileSize: fileSize !== undefined ? Math.max(0, Number(fileSize) || 0) : 0,
      checksum: typeof checksum === 'string' ? checksum.trim() : '',
      version: typeof version === 'string' && version.trim() ? version.trim() : '1.0.0',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      createdBy: req.user._id,
    });

    // Return sanitized metadata without privateObjectKey or privateExternalUrl
    const sanitized = await DigitalAsset.findById(asset._id).lean();
    return sendSuccess(res, sanitized, 'Digital asset metadata created.', 201);
  } catch (error: any) {
    if (error instanceof FileValidationError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message);
  }
};

// POST /api/assets/upload (Admin only: upload digital asset directly to R2 and record DigitalAsset atomically)
export const uploadDigitalAsset = async (req: AuthRequest, res: Response) => {
  let uploadedKey: string | null = null;
  try {
    if (!req.file) {
      return sendError(res, 'File is required.', 400);
    }

    const { productId, bundleId, purchaseOptionDuration, version } = req.body;
    if (!productId && !bundleId) {
      return sendError(res, 'productId or bundleId is required.', 400);
    }
    if (productId && !mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, 'Invalid productId.', 400);
    }
    if (bundleId && !mongoose.Types.ObjectId.isValid(bundleId)) {
      return sendError(res, 'Invalid bundleId.', 400);
    }
    if (
      purchaseOptionDuration !== undefined &&
      purchaseOptionDuration !== null &&
      purchaseOptionDuration !== '' &&
      !(DURATION_TYPES as readonly string[]).includes(purchaseOptionDuration)
    ) {
      return sendError(res, 'Invalid purchaseOptionDuration.', 400);
    }

    if (productId) {
      const product = await Product.findById(productId).select('_id').lean();
      if (!product) return sendError(res, 'Product not found.', 404);
    }
    if (bundleId) {
      const bundle = await Bundle.findById(bundleId).select('_id').lean();
      if (!bundle) return sendError(res, 'Bundle not found.', 404);
    }

    const uploadResult = await uploadFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      category: bundleId ? 'bundle_asset' : 'digital_asset',
      entityId: productId || bundleId,
    });
    uploadedKey = uploadResult.objectKey;

    const asset = await DigitalAsset.create({
      ...(productId ? { product: productId } : {}),
      ...(bundleId ? { bundle: bundleId } : {}),
      purchaseOptionDuration: purchaseOptionDuration || null,
      assetType: 'file',
      storageProvider: 'cloudflare_r2',
      privateObjectKey: uploadResult.objectKey,
      originalFilename: req.file.originalname,
      mimeType: uploadResult.contentType,
      fileSize: uploadResult.size,
      checksum: uploadResult.checksum,
      version: typeof version === 'string' && version.trim() ? version.trim() : '1.0.0',
      isActive: true,
      createdBy: req.user._id,
    });

    const sanitized = await DigitalAsset.findById(asset._id).lean();
    return sendSuccess(res, sanitized, 'Digital asset uploaded and registered.', 201);
  } catch (error: any) {
    // Prevent orphaned R2 object if MongoDB create failed
    if (uploadedKey) {
      await deleteFile(uploadedKey).catch(() => {});
    }
    if (error instanceof FileValidationError || error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message);
  }
};

// GET /api/assets/:id/metadata (Admin only)
export const getDigitalAssetMetadata = async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid asset ID.', 400);
    }

    const asset = await DigitalAsset.findById(id).select('+privateObjectKey').lean();
    if (!asset) return sendError(res, 'Digital asset not found.', 404);

    let storageMeta = null;
    if (asset.privateObjectKey) {
      storageMeta = await getFileMetadata(asset.privateObjectKey);
    }

    const { privateObjectKey: _omitted, ...publicAsset } = asset;
    return sendSuccess(res, { asset: publicAsset, storageMeta });
  } catch (error: any) {
    if (error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message);
  }
};

// DELETE /api/assets/:id (Admin only)
export const deleteDigitalAsset = async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id || '');
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return sendError(res, 'Invalid asset ID.', 400);
    }

    const asset = await DigitalAsset.findById(id).select('+privateObjectKey');
    if (!asset) return sendError(res, 'Digital asset not found.', 404);

    if (asset.privateObjectKey) {
      await deleteFile(asset.privateObjectKey);
    }

    await asset.deleteOne();
    return sendSuccess(res, null, 'Digital asset and storage object deleted.');
  } catch (error: any) {
    if (error instanceof R2StorageError || error instanceof FileValidationError) {
      return sendError(res, error.message, error.statusCode);
    }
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
