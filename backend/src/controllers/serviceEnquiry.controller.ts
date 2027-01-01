import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { ServiceCategory } from '../models/ServiceCategory';
import { Service } from '../models/Service';
import { ServiceEnquiry } from '../models/ServiceEnquiry';
import { User } from '../models/User';
import { sendPushNotification } from '../services/notification.service';
import { deleteFile, generatePresignedDownloadUrl, R2StorageError, uploadFile } from '../services/r2.service';
import { FileValidationError } from '../utils/fileValidation';
import { logger } from '../utils/logger';
import { sendError, sendPaginated, sendSuccess } from '../utils/response';
import {
  generateEnquiryNumber,
  sanitizeEnquiryForCustomer,
  ServiceValidationError,
  validateDynamicEnquiryAnswers,
} from '../utils/serviceValidation';

const MAX_ENQUIRY_ATTACHMENTS = 10;

// POST /api/service-enquiries
export const createServiceEnquiry = async (req: AuthRequest, res: Response) => {
  try {
    const serviceId = String(req.body?.serviceId || '').trim();
    if (!serviceId || !mongoose.Types.ObjectId.isValid(serviceId)) {
      return sendError(res, 'Valid serviceId is required.', 400);
    }

    const service = await Service.findById(serviceId).lean();
    if (!service || !service.isActive) {
      return sendError(res, 'Selected service is not available for new enquiries.', 400);
    }

    const category = await ServiceCategory.findById(service.category).lean();
    if (!category || !category.isActive) {
      return sendError(res, 'Selected service category is currently inactive.', 400);
    }

    const projectTitle = String(req.body?.projectTitle || '').trim();
    const requirementsSummary = String(req.body?.requirementsSummary || '').trim();
    if (projectTitle.length < 3 || projectTitle.length > 200) {
      return sendError(res, 'Project title must be between 3 and 200 characters.', 400);
    }
    if (requirementsSummary.length < 10 || requirementsSummary.length > 10000) {
      return sendError(res, 'Requirements summary must be between 10 and 10000 characters.', 400);
    }

    const validatedAnswers = validateDynamicEnquiryAnswers(
      service.enquiryFieldSchema || [],
      req.body?.dynamicAnswers
    );

    const enquiry = await ServiceEnquiry.create({
      enquiryNumber: generateEnquiryNumber(),
      customer: req.user._id,
      service: service._id,
      serviceTitleSnapshot: service.title,
      serviceSlugSnapshot: service.slug,
      projectTitle,
      requirementsSummary,
      dynamicAnswers: validatedAnswers,
      targetTimeline: typeof req.body?.targetTimeline === 'string' ? req.body.targetTimeline.trim().slice(0, 160) : '',
      budgetPreference: typeof req.body?.budgetPreference === 'string' ? req.body.budgetPreference.trim().slice(0, 160) : '',
      status: 'submitted',
      statusHistory: [
        {
          status: 'submitted',
          note: 'Enquiry submitted by customer.',
          changedBy: req.user._id,
          changedAt: new Date(),
        },
      ],
    });

    // Best-effort persisted notifications to customer + admins
    try {
      const customerId = req.user._id.toString();
      await sendPushNotification(
        customerId,
        'Service Enquiry Received',
        `Your enquiry ${enquiry.enquiryNumber} for ${service.title} has been submitted.`,
        'service',
        `/dashboard/services/enquiries/${enquiry._id}`,
        { eventKey: `enquiry_created_customer_${enquiry._id}` }
      );

      const admins = await User.find({ role: 'admin' }).select('_id').lean();
      await Promise.allSettled(
        admins.map((adminUser) =>
          sendPushNotification(
            adminUser._id.toString(),
            'New Service Enquiry',
            `${req.user?.name || req.user?.email || 'A customer'} submitted ${enquiry.enquiryNumber} (${service.title}).`,
            'service',
            `/admin/services?tab=enquiries&enquiryId=${enquiry._id}`,
            { eventKey: `enquiry_created_admin_${enquiry._id}_${adminUser._id}` }
          )
        )
      );
    } catch (notifErr: any) {
      logger.warn('Notification dispatch failed during enquiry creation:', notifErr?.message || notifErr);
    }

    return sendSuccess(
      res,
      sanitizeEnquiryForCustomer(enquiry),
      'Service enquiry submitted successfully.',
      201
    );
  } catch (error: any) {
    if (error instanceof ServiceValidationError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error?.message || 'Failed to submit service enquiry.', 500);
  }
};

// GET /api/service-enquiries/me
export const getMyServiceEnquiries = async (req: AuthRequest, res: Response) => {
  try {
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
    const skip = (page - 1) * limit;

    const filter: Record<string, any> = { customer: req.user._id };
    if (req.query.status) {
      filter.status = String(req.query.status);
    }

    const [enquiries, total] = await Promise.all([
      ServiceEnquiry.find(filter)
        .populate('service', 'title slug shortDescription estimatedTimeline')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ServiceEnquiry.countDocuments(filter),
    ]);

    return sendPaginated(
      res,
      enquiries.map((e) => sanitizeEnquiryForCustomer(e)),
      page,
      limit,
      total
    );
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to load your service enquiries.', 500);
  }
};

// GET /api/service-enquiries/:id
export const getMyServiceEnquiryDetail = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid enquiry ID.', 400);
    }

    const enquiry = await ServiceEnquiry.findById(id)
      .populate('service', 'title slug shortDescription estimatedTimeline deliverables enquiryFieldSchema')
      .lean();

    if (!enquiry) {
      return sendError(res, 'Service enquiry not found.', 404);
    }

    if (enquiry.customer.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized to view this enquiry.', 403);
    }

    return sendSuccess(res, sanitizeEnquiryForCustomer(enquiry), 'Service enquiry retrieved.');
  } catch (error: any) {
    return sendError(res, error?.message || 'Failed to fetch enquiry details.', 500);
  }
};

// POST /api/service-enquiries/:id/attachments
export const uploadServiceEnquiryAttachment = async (req: AuthRequest, res: Response) => {
  let uploadedKey: string | null = null;
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid enquiry ID.', 400);
    }

    if (!req.file) {
      return sendError(res, 'Attachment file is required.', 400);
    }

    const enquiry = await ServiceEnquiry.findById(id);
    if (!enquiry) {
      return sendError(res, 'Service enquiry not found.', 404);
    }

    const isOwner = enquiry.customer.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized to attach files to this enquiry.', 403);
    }

    if (['closed', 'cancelled'].includes(enquiry.status)) {
      return sendError(res, 'Cannot upload attachments to a closed or cancelled enquiry.', 400);
    }

    if (enquiry.attachments.length >= MAX_ENQUIRY_ATTACHMENTS) {
      return sendError(res, `Maximum ${MAX_ENQUIRY_ATTACHMENTS} attachments allowed per enquiry.`, 400);
    }

    const uploaded = await uploadFile({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      category: 'service_enquiry_attachment',
      entityId: enquiry._id.toString(),
      metadata: {
        uploadedBy: req.user._id.toString(),
        enquiryId: enquiry._id.toString(),
      },
    });
    uploadedKey = uploaded.objectKey;

    enquiry.attachments.push({
      objectKey: uploaded.objectKey,
      originalFilename: req.file.originalname,
      mimeType: uploaded.contentType,
      fileSize: uploaded.size,
      checksum: uploaded.checksum,
      uploadedAt: new Date(),
    });

    await enquiry.save();

    return sendSuccess(
      res,
      sanitizeEnquiryForCustomer(enquiry),
      'Enquiry attachment uploaded securely.',
      201
    );
  } catch (error: any) {
    if (uploadedKey) {
      await deleteFile(uploadedKey).catch(() => {});
    }
    if (error instanceof FileValidationError || error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error?.message || 'Failed to upload attachment.', 500);
  }
};

// GET /api/service-enquiries/:id/attachments/:attachmentId/download
export const getServiceEnquiryAttachmentDownloadUrl = async (req: AuthRequest, res: Response) => {
  try {
    const { id, attachmentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return sendError(res, 'Invalid enquiry ID.', 400);
    }

    const enquiry = await ServiceEnquiry.findById(id).lean();
    if (!enquiry) {
      return sendError(res, 'Service enquiry not found.', 404);
    }

    const isOwner = enquiry.customer.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return sendError(res, 'Not authorized to download this attachment.', 403);
    }

    const attachment = (enquiry.attachments || []).find(
      (att: any) => att._id && att._id.toString() === String(attachmentId)
    );
    if (!attachment) {
      return sendError(res, 'Attachment not found on this enquiry.', 404);
    }

    const signed = await generatePresignedDownloadUrl({
      objectKey: attachment.objectKey,
      expiresInSeconds: 300,
      downloadFilename: attachment.originalFilename,
    });

    return sendSuccess(
      res,
      {
        downloadUrl: signed.downloadUrl,
        expiresIn: signed.expiresIn,
        expiresAt: new Date(Date.now() + signed.expiresIn * 1000).toISOString(),
        filename: attachment.originalFilename,
        mimeType: attachment.mimeType,
        fileSize: attachment.fileSize,
      },
      'Signed attachment download URL generated.'
    );
  } catch (error: any) {
    if (error instanceof FileValidationError || error instanceof R2StorageError) {
      return sendError(res, error.message, error.statusCode);
    }
    return sendError(res, error?.message || 'Failed to generate download URL.', 500);
  }
};
