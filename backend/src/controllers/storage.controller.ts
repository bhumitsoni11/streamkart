import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { User } from '../models/User';
import { Product } from '../models/Product';
import { Bundle } from '../models/Bundle';
import { Order } from '../models/Order';
import { DigitalAsset } from '../models/DigitalAsset';
import { ServiceEnquiry } from '../models/ServiceEnquiry';
import {
  deleteFile,
  generatePresignedUploadUrl,
  getFileMetadata,
  R2StorageError,
  uploadFile,
} from '../services/r2.service';
import {
  FileValidationError,
  isValidUploadCategory,
  UploadCategory,
  validateObjectKey,
} from '../utils/fileValidation';
import { isPaidPaymentStatus } from '../utils/pricing';
import { sendError, sendSuccess } from '../utils/response';

const authorizeUploadScope = async (
  req: AuthRequest,
  category: UploadCategory,
  rawEntityId?: string
): Promise<{ allowed: boolean; entityId: string; statusCode?: number; error?: string; orderDoc?: any }> => {
  const role = req.user?.role;

  if (category === 'profile_avatar') {
    return { allowed: true, entityId: req.user._id.toString() };
  }

  if (['product_image', 'bundle_image', 'digital_asset', 'bundle_asset', 'service_image'].includes(category)) {
    if (role !== 'admin') {
      return {
        allowed: false,
        entityId: '',
        statusCode: 403,
        error: 'Only administrators can upload catalog assets.',
      };
    }
    return { allowed: true, entityId: rawEntityId || 'catalog' };
  }

  if (category === 'service_enquiry_attachment') {
    if (!rawEntityId || !mongoose.Types.ObjectId.isValid(rawEntityId)) {
      return { allowed: false, entityId: '', statusCode: 400, error: 'Valid enquiryId is required.' };
    }
    const enquiry = await ServiceEnquiry.findById(rawEntityId).select('customer status').lean();
    if (!enquiry) {
      return { allowed: false, entityId: '', statusCode: 404, error: 'Service enquiry not found.' };
    }
    if (enquiry.customer.toString() !== req.user._id.toString() && role !== 'admin') {
      return {
        allowed: false,
        entityId: '',
        statusCode: 403,
        error: 'Not authorized to upload attachments for this enquiry.',
      };
    }
    if (['closed', 'cancelled'].includes(enquiry.status) && role !== 'admin') {
      return {
        allowed: false,
        entityId: '',
        statusCode: 400,
        error: 'Cannot upload attachments to a closed or cancelled enquiry.',
      };
    }
    return { allowed: true, entityId: enquiry._id.toString() };
  }

  if (category === 'seller_file') {
    if (role !== 'seller' && role !== 'admin') {
      return {
        allowed: false,
        entityId: '',
        statusCode: 403,
        error: 'Seller or admin role required.',
      };
    }
    return { allowed: true, entityId: req.user._id.toString() };
  }

  if (category === 'order_delivery') {
    if (!rawEntityId || !mongoose.Types.ObjectId.isValid(rawEntityId)) {
      return { allowed: false, entityId: '', statusCode: 400, error: 'Valid orderId is required.' };
    }
    const order = await Order.findById(rawEntityId);
    if (!order) {
      return { allowed: false, entityId: '', statusCode: 404, error: 'Order not found.' };
    }
    const isSeller = order.seller && order.seller.toString() === req.user._id.toString();
    if (!isSeller && role !== 'admin') {
      return {
        allowed: false,
        entityId: '',
        statusCode: 403,
        error: 'Only the order seller or admin can upload order delivery assets.',
      };
    }
    if (!isPaidPaymentStatus(order.paymentStatus) || order.orderStatus === 'cancelled') {
      return {
        allowed: false,
        entityId: '',
        statusCode: 400,
        error: 'Cannot upload delivery assets for an unpaid or cancelled order.',
      };
    }
    return { allowed: true, entityId: order._id.toString(), orderDoc: order };
  }

  return { allowed: false, entityId: '', statusCode: 400, error: 'Unsupported upload category.' };
};

// POST /api/storage/upload
export const uploadToR2 = async (req: AuthRequest, res: Response) => {
  let uploadedKey: string | null = null;
  try {
    if (!req.file) {
      return sendError(res, 'File is required.', 400);
    }

    const category = req.body?.category;
    const rawEntityId = typeof req.body?.entityId === 'string' ? req.body.entityId.trim() : undefined;

    if (!isValidUploadCategory(category)) {
      return sendError(res, 'Valid upload category is required.', 400);
    }

    const scope = await authorizeUploadScope(req, category, rawEntityId);
    if (!scope.allowed) {
      return sendError(res, scope.error || 'Not authorized.', scope.statusCode || 403);
    }

    const result = await uploadFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      category,
      entityId: scope.entityId,
    });
    uploadedKey = result.objectKey;

    // Persist metadata references on the corresponding model without leaving dangling records
    if (category === 'profile_avatar') {
      const prevAvatarKey = req.user.avatarKey;
      await User.findByIdAndUpdate(req.user._id, {
        $set: {
          avatarKey: result.objectKey,
          ...(result.publicUrl ? { avatar: result.publicUrl } : {}),
        },
      });
      if (prevAvatarKey && prevAvatarKey !== result.objectKey) {
        deleteFile(prevAvatarKey).catch(() => {});
      }
    } else if (category === 'product_image' && rawEntityId && mongoose.Types.ObjectId.isValid(rawEntityId)) {
      const updated = await Product.findByIdAndUpdate(rawEntityId, {
        $push: {
          imageKeys: result.objectKey,
          ...(result.publicUrl ? { images: result.publicUrl } : {}),
        },
      });
      if (!updated) {
        await deleteFile(result.objectKey);
        return sendError(res, 'Product not found.', 404);
      }
    } else if (category === 'bundle_image' && rawEntityId && mongoose.Types.ObjectId.isValid(rawEntityId)) {
      const updated = await Bundle.findByIdAndUpdate(rawEntityId, {
        $push: {
          imageKeys: result.objectKey,
          ...(result.publicUrl ? { images: result.publicUrl } : {}),
        },
      });
      if (!updated) {
        await deleteFile(result.objectKey);
        return sendError(res, 'Bundle not found.', 404);
      }
    } else if (category === 'order_delivery' && scope.orderDoc) {
      const asset = await DigitalAsset.create({
        order: scope.orderDoc._id,
        product: scope.orderDoc.product,
        bundle: scope.orderDoc.bundle,
        assetType: 'file',
        storageProvider: 'cloudflare_r2',
        privateObjectKey: result.objectKey,
        originalFilename: req.file.originalname,
        mimeType: result.contentType,
        fileSize: result.size,
        checksum: result.checksum,
        isActive: true,
        createdBy: req.user._id,
      });
      await Order.findByIdAndUpdate(scope.orderDoc._id, {
        $addToSet: { deliveryAssets: asset._id },
      });
      return sendSuccess(
        res,
        {
          assetId: asset._id,
          objectKey: result.visibility === 'public' ? result.objectKey : undefined,
          visibility: result.visibility,
          contentType: result.contentType,
          size: result.size,
          checksum: result.checksum,
        },
        'Order delivery asset uploaded successfully.',
        201
      );
    }

    return sendSuccess(
      res,
      {
        objectKey: result.visibility === 'public' || req.user.role === 'admin' ? result.objectKey : undefined,
        visibility: result.visibility,
        publicUrl: result.publicUrl,
        contentType: result.contentType,
        size: result.size,
        checksum: result.checksum,
      },
      'File uploaded successfully.',
      201
    );
  } catch (error: any) {
    if (uploadedKey) {
      await deleteFile(uploadedKey).catch(() => {});
    }
    if (error instanceof FileValidationError || error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Upload failed.', 500);
  }
};

// POST /api/storage/presign-upload
export const presignUploadToR2 = async (req: AuthRequest, res: Response) => {
  try {
    const { category, originalName, mimeType, fileSize, entityId, expiresInSeconds } = req.body;

    if (!isValidUploadCategory(category)) {
      return sendError(res, 'Valid upload category is required.', 400);
    }

    const scope = await authorizeUploadScope(
      req,
      category,
      typeof entityId === 'string' ? entityId.trim() : undefined
    );
    if (!scope.allowed) {
      return sendError(res, scope.error || 'Not authorized.', scope.statusCode || 403);
    }

    const presigned = await generatePresignedUploadUrl({
      category,
      originalName,
      mimeType,
      fileSize,
      entityId: scope.entityId,
      expiresInSeconds,
    });

    return sendSuccess(res, presigned, 'Presigned upload URL generated.');
  } catch (error: any) {
    if (error instanceof FileValidationError || error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to generate presigned upload URL.', 500);
  }
};

// GET /api/storage/metadata?objectKey=... (Admin only)
export const getStorageMetadata = async (req: AuthRequest, res: Response) => {
  try {
    const safeKey = validateObjectKey(req.query.objectKey);
    const meta = await getFileMetadata(safeKey);
    if (!meta) {
      return sendError(res, 'Object not found in storage.', 404);
    }
    return sendSuccess(res, meta);
  } catch (error: any) {
    if (error instanceof FileValidationError || error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to retrieve object metadata.', 500);
  }
};

// DELETE /api/storage (Admin only)
export const deleteFromR2 = async (req: AuthRequest, res: Response) => {
  try {
    const safeKey = validateObjectKey(req.body?.objectKey || req.query.objectKey);
    const result = await deleteFile(safeKey);
    return sendSuccess(res, result, 'File deleted from storage.');
  } catch (error: any) {
    if (error instanceof FileValidationError || error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error.message || 'Failed to delete object.', 500);
  }
};
