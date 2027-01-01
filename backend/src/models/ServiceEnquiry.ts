import mongoose, { Schema, Document } from 'mongoose';

export const ENQUIRY_STATUSES = [
  'submitted',
  'under_review',
  'info_requested',
  'quoted',
  'closed',
  'cancelled',
] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export interface IEnquiryAttachment {
  _id?: mongoose.Types.ObjectId;
  objectKey: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  checksum?: string;
  uploadedAt: Date;
}

export interface IEnquiryStatusHistoryEntry {
  status: EnquiryStatus;
  note?: string;
  changedBy: mongoose.Types.ObjectId;
  changedAt: Date;
}

export interface IServiceEnquiry extends Document {
  enquiryNumber: string;
  customer: mongoose.Types.ObjectId;
  service: mongoose.Types.ObjectId;
  serviceTitleSnapshot: string;
  serviceSlugSnapshot: string;
  projectTitle: string;
  requirementsSummary: string;
  dynamicAnswers: Record<string, string | number>;
  targetTimeline?: string;
  budgetPreference?: string;
  attachments: IEnquiryAttachment[];
  status: EnquiryStatus;
  adminNotes?: string;
  statusHistory: IEnquiryStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

const enquiryAttachmentSchema = new Schema<IEnquiryAttachment>(
  {
    objectKey: { type: String, required: true, trim: true },
    originalFilename: { type: String, required: true, trim: true, maxlength: 255 },
    mimeType: { type: String, required: true, trim: true, maxlength: 150 },
    fileSize: { type: Number, required: true, min: 1 },
    checksum: { type: String, trim: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const statusHistorySchema = new Schema<IEnquiryStatusHistoryEntry>(
  {
    status: { type: String, enum: ENQUIRY_STATUSES, required: true },
    note: { type: String, trim: true, maxlength: 1000 },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const serviceEnquirySchema = new Schema<IServiceEnquiry>(
  {
    enquiryNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    customer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    service: {
      type: Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
      index: true,
    },
    serviceTitleSnapshot: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    serviceSlugSnapshot: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    projectTitle: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 200,
    },
    requirementsSummary: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 10000,
    },
    dynamicAnswers: {
      type: Schema.Types.Mixed,
      default: {},
    },
    targetTimeline: {
      type: String,
      trim: true,
      default: '',
      maxlength: 160,
    },
    budgetPreference: {
      type: String,
      trim: true,
      default: '',
      maxlength: 160,
    },
    attachments: {
      type: [enquiryAttachmentSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ENQUIRY_STATUSES,
      default: 'submitted',
      index: true,
    },
    adminNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 4000,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

serviceEnquirySchema.index({ customer: 1, createdAt: -1 });
serviceEnquirySchema.index({ status: 1, createdAt: -1 });
serviceEnquirySchema.index({ projectTitle: 'text', enquiryNumber: 'text' });

export const ServiceEnquiry = mongoose.model<IServiceEnquiry>(
  'ServiceEnquiry',
  serviceEnquirySchema
);
