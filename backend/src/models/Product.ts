import mongoose, { Schema, Document } from 'mongoose';
import {
  ALL_PRODUCT_CATEGORIES,
  DELIVERY_TYPES,
  DeliveryType,
  DURATION_TYPES,
  DurationType,
} from '../utils/d2c';

export interface IAccessRules {
  accessDurationDays?: number | null;
  maxDownloads?: number | null;
  allowDownload?: boolean;
  licenseType?: string;
  allowHostedLink?: boolean;
  limitations?: string;
}

export interface IPurchaseOption {
  durationType: DurationType;
  price: number;
  originalPrice?: number;
  enabled: boolean;
  deliveryType: DeliveryType;
  accessRules?: IAccessRules;
}

export interface IProduct extends Document {
  title: string;
  slug?: string;
  description: string;
  shortDescription?: string;
  category: string;
  tags: string[];
  images: string[];
  imageKeys?: string[];
  status: 'draft' | 'active' | 'inactive' | 'pending' | 'sold';
  featured: boolean;
  createdBy?: mongoose.Types.ObjectId;
  purchaseOptions: IPurchaseOption[];
  isLegacy: boolean;
  // Legacy fields retained strictly for backward-compatible reads of historical products/orders
  planName?: string;
  deviceLoginCount?: number;
  deviceLoginType?: string;
  logo: string;
  price: number;
  originalPrice?: number;
  seller?: mongoose.Types.ObjectId;
  masterProduct?: mongoose.Types.ObjectId;
  features: string[];
  duration: string;
  ratings: number;
  totalReviews: number;
  totalSales: number;
  createdAt: Date;
  updatedAt: Date;
}

const accessRulesSchema = new Schema<IAccessRules>(
  {
    accessDurationDays: { type: Number, min: 1, default: null },
    maxDownloads: { type: Number, min: 1, default: null },
    allowDownload: { type: Boolean, default: false },
    licenseType: { type: String, trim: true, default: '' },
    allowHostedLink: { type: Boolean, default: false },
    limitations: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false }
);

const purchaseOptionSchema = new Schema<IPurchaseOption>(
  {
    durationType: {
      type: String,
      enum: DURATION_TYPES,
      required: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    originalPrice: {
      type: Number,
      min: 0,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    deliveryType: {
      type: String,
      enum: DELIVERY_TYPES,
      required: true,
      default: 'file',
    },
    accessRules: {
      type: accessRulesSchema,
      default: () => ({}),
    },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 200,
    },
    slug: {
      type: String,
      trim: true,
      lowercase: true,
    },
    description: {
      type: String,
      maxlength: 5000,
      default: '',
    },
    shortDescription: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: ALL_PRODUCT_CATEGORIES,
    },
    tags: {
      type: [String],
      default: [],
    },
    images: {
      type: [String],
      default: [],
    },
    imageKeys: {
      type: [String],
      default: [],
    },
    featured: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    purchaseOptions: {
      type: [purchaseOptionSchema],
      default: [],
      validate: {
        validator: (opts: IPurchaseOption[]) => {
          const durations = opts.map((o) => o.durationType);
          return new Set(durations).size === durations.length;
        },
        message: 'Duplicate durationType in purchaseOptions is not allowed.',
      },
    },
    isLegacy: {
      type: Boolean,
      default: false,
    },
    // Legacy fields kept optional for backward compatibility with existing products & orders
    planName: {
      type: String,
      trim: true,
    },
    deviceLoginCount: {
      type: Number,
      min: 1,
      max: 5,
    },
    deviceLoginType: {
      type: String,
      enum: ['Mobile Only', 'TV/PC Only', 'Own Mail', 'Own Number'],
    },
    logo: {
      type: String,
      default: '',
    },
    price: {
      type: Number,
      min: 0,
      default: 0,
    },
    originalPrice: {
      type: Number,
      min: 0,
    },
    seller: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    masterProduct: {
      type: Schema.Types.ObjectId,
      ref: 'MasterProduct',
    },
    status: {
      type: String,
      enum: ['draft', 'active', 'inactive', 'pending', 'sold'],
      default: 'pending',
    },
    features: {
      type: [String],
      default: [],
    },
    duration: {
      type: String,
      default: '1 month',
    },
    ratings: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    totalReviews: {
      type: Number,
      default: 0,
    },
    totalSales: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ title: 'text', description: 'text', tags: 'text' });
productSchema.index({ slug: 1 }, { unique: true, sparse: true });
productSchema.index({ status: 1 });
productSchema.index({ category: 1 });
productSchema.index({ seller: 1 });
productSchema.index({ createdBy: 1, status: 1 });
productSchema.index({ featured: 1, status: 1, createdAt: -1 });
productSchema.index({ tags: 1 });
productSchema.index({ price: 1 });
productSchema.index({ ratings: -1 });
productSchema.index({ category: 1, status: 1, createdAt: -1 });
productSchema.index({ seller: 1, status: 1, createdAt: -1 });
productSchema.index({ createdAt: -1 });

export const Product = mongoose.model<IProduct>('Product', productSchema);
