import mongoose, { Schema, Document } from 'mongoose';

export const ENQUIRY_FIELD_TYPES = ['text', 'textarea', 'select', 'url', 'number'] as const;
export type EnquiryFieldType = (typeof ENQUIRY_FIELD_TYPES)[number];

export interface IServiceProcessStep {
  stepNumber: number;
  title: string;
  description: string;
}

export interface IServiceEnquiryField {
  key: string;
  label: string;
  type: EnquiryFieldType;
  required: boolean;
  options?: string[];
  placeholder?: string;
  helperText?: string;
}

export interface IServiceFaq {
  question: string;
  answer: string;
}

export interface IService extends Document {
  title: string;
  slug: string;
  category: mongoose.Types.ObjectId;
  shortDescription: string;
  description: string;
  images: string[];
  deliverables: string[];
  scopeHighlights: string[];
  processSteps: IServiceProcessStep[];
  estimatedTimeline: string;
  customerRequirements: string[];
  enquiryFieldSchema: IServiceEnquiryField[];
  faqs: IServiceFaq[];
  featured: boolean;
  isActive: boolean;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const processStepSchema = new Schema<IServiceProcessStep>(
  {
    stepNumber: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
  },
  { _id: false }
);

const enquiryFieldSchema = new Schema<IServiceEnquiryField>(
  {
    key: { type: String, required: true, trim: true, maxlength: 64 },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: ENQUIRY_FIELD_TYPES, required: true },
    required: { type: Boolean, default: false },
    options: { type: [String], default: [] },
    placeholder: { type: String, trim: true, maxlength: 200 },
    helperText: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const faqSchema = new Schema<IServiceFaq>(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    answer: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { _id: false }
);

const serviceSchema = new Schema<IService>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 180,
    },
    category: {
      type: Schema.Types.ObjectId,
      ref: 'ServiceCategory',
      required: true,
      index: true,
    },
    shortDescription: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 12000,
    },
    images: {
      type: [String],
      default: [],
    },
    deliverables: {
      type: [String],
      default: [],
    },
    scopeHighlights: {
      type: [String],
      default: [],
    },
    processSteps: {
      type: [processStepSchema],
      default: [],
    },
    estimatedTimeline: {
      type: String,
      trim: true,
      default: '',
      maxlength: 120,
    },
    customerRequirements: {
      type: [String],
      default: [],
    },
    enquiryFieldSchema: {
      type: [enquiryFieldSchema],
      default: [],
    },
    faqs: {
      type: [faqSchema],
      default: [],
    },
    featured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

serviceSchema.index({ title: 'text', shortDescription: 'text', description: 'text' });
serviceSchema.index({ isActive: 1, category: 1, featured: -1, createdAt: -1 });

export const Service = mongoose.model<IService>('Service', serviceSchema);
