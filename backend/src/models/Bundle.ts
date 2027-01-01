import mongoose, { Schema, Document } from 'mongoose';
import { BUNDLE_CATEGORIES, DURATION_TYPES, DurationType } from '../utils/d2c';

export interface IBundleProduct {
  masterProduct: mongoose.Types.ObjectId;
  price: number;
  duration: string;
  accountType: string;
  screens: string;
  warranty: string;
  deliveryTime: string;
  autoRenewal: boolean;
  notes: string;
}

export interface IBundleIncludedProduct {
  product: mongoose.Types.ObjectId;
  titleSnapshot?: string;
}

export interface IBundlePurchaseOption {
  durationType: DurationType;
  price: number;
  originalPrice?: number;
  enabled: boolean;
}

export interface IBundle extends Document {
  title: string;
  slug?: string;
  description: string;
  category: string;
  images: string[];
  imageKeys?: string[];
  thumbnail: string;
  bannerImage: string;
  tags: string[];
  status: 'draft' | 'active' | 'inactive' | 'pending' | 'sold';
  visibility: 'public' | 'hidden';
  enabled: boolean;
  createdBy?: mongoose.Types.ObjectId;
  includedProducts: IBundleIncludedProduct[];
  purchaseOptions: IBundlePurchaseOption[];
  isLegacy: boolean;
  // Legacy fields retained for historical Bundle / BundleOrder compatibility
  seller?: mongoose.Types.ObjectId;
  products: IBundleProduct[];
  bundlePrice: number;
  originalPrice: number;
  duration: string;
  ratings: number;
  totalReviews: number;
  totalSales: number;
  createdAt: Date;
  updatedAt: Date;
}

const bundleProductSchema = new Schema<IBundleProduct>({
  masterProduct: {
    type: Schema.Types.ObjectId,
    ref: 'MasterProduct',
    required: true,
  },
  price: { type: Number, required: true, min: 0 },
  duration: { type: String, default: '1 month' },
  accountType: { type: String, default: 'Shared' },
  screens: { type: String, default: '1 Screen' },
  warranty: { type: String, default: 'Full' },
  deliveryTime: { type: String, default: 'Instant' },
  autoRenewal: { type: Boolean, default: false },
  notes: { type: String, default: '' },
});

const bundleIncludedProductSchema = new Schema<IBundleIncludedProduct>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    titleSnapshot: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const bundlePurchaseOptionSchema = new Schema<IBundlePurchaseOption>(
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
  },
  { _id: false }
);

const bundleSchema = new Schema<IBundle>(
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
      maxlength: 3000,
      default: '',
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: BUNDLE_CATEGORIES,
    },
    images: {
      type: [String],
      default: [],
    },
    imageKeys: {
      type: [String],
      default: [],
    },
    thumbnail: {
      type: String,
      default: '',
    },
    bannerImage: {
      type: String,
      default: '',
    },
    tags: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ['draft', 'active', 'inactive', 'pending', 'sold'],
      default: 'pending',
    },
    visibility: {
      type: String,
      enum: ['public', 'hidden'],
      default: 'public',
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    includedProducts: {
      type: [bundleIncludedProductSchema],
      default: [],
      validate: {
        validator: (val: IBundleIncludedProduct[]) => {
          if (!val || val.length === 0) return true;
          if (val.length < 2) return false;
          const ids = val.map((item) => item.product.toString());
          return new Set(ids).size === ids.length;
        },
        message: 'A D2C bundle must contain at least 2 unique products.',
      },
    },
    purchaseOptions: {
      type: [bundlePurchaseOptionSchema],
      default: [],
      validate: {
        validator: (opts: IBundlePurchaseOption[]) => {
          const durations = opts.map((o) => o.durationType);
          return new Set(durations).size === durations.length;
        },
        message: 'Duplicate durationType in bundle purchaseOptions is not allowed.',
      },
    },
    isLegacy: {
      type: Boolean,
      default: false,
    },
    seller: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    products: {
      type: [bundleProductSchema],
      default: [],
    },
    bundlePrice: {
      type: Number,
      min: 0,
      default: 0,
    },
    originalPrice: {
      type: Number,
      min: 0,
      default: 0,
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

bundleSchema.index({ title: 'text', description: 'text', tags: 'text' });
bundleSchema.index({ slug: 1 }, { unique: true, sparse: true });
bundleSchema.index({ seller: 1 });
bundleSchema.index({ createdBy: 1, enabled: 1 });
bundleSchema.index({ status: 1, enabled: 1 });
bundleSchema.index({ category: 1 });

export const Bundle = mongoose.model<IBundle>('Bundle', bundleSchema);
