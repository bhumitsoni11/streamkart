import mongoose, { Schema, Document } from 'mongoose';
import { DELIVERY_TYPES, DeliveryType, DURATION_TYPES, DurationType } from '../utils/d2c';

export interface IDigitalAsset extends Document {
  product?: mongoose.Types.ObjectId;
  bundle?: mongoose.Types.ObjectId;
  order?: mongoose.Types.ObjectId;
  purchaseOptionDuration?: DurationType | null;
  assetType: DeliveryType;
  storageProvider: 'cloudflare_r2';
  privateObjectKey: string;
  privateExternalUrl?: string;
  accessInstructions?: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  checksum: string;
  version: string;
  isActive: boolean;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const digitalAssetSchema = new Schema<IDigitalAsset>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: false,
    },
    bundle: {
      type: Schema.Types.ObjectId,
      ref: 'Bundle',
      required: false,
    },
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: false,
    },
    purchaseOptionDuration: {
      type: String,
      enum: DURATION_TYPES,
      default: null,
    },
    assetType: {
      type: String,
      enum: DELIVERY_TYPES,
      required: true,
    },
    storageProvider: {
      type: String,
      enum: ['cloudflare_r2'],
      required: true,
      default: 'cloudflare_r2',
    },
    privateObjectKey: {
      type: String,
      trim: true,
      default: '',
      select: false, // Never expose private storage object keys in default or public queries
    },
    privateExternalUrl: {
      type: String,
      trim: true,
      default: '',
      select: false, // Never expose private hosted/external URLs in default or public queries
    },
    accessInstructions: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
      select: false,
    },
    originalFilename: {
      type: String,
      trim: true,
      default: '',
    },
    mimeType: {
      type: String,
      trim: true,
      default: '',
    },
    fileSize: {
      type: Number,
      min: 0,
      default: 0,
    },
    checksum: {
      type: String,
      trim: true,
      default: '',
    },
    version: {
      type: String,
      trim: true,
      default: '1.0.0',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

digitalAssetSchema.index({ product: 1, isActive: 1 });
digitalAssetSchema.index({ product: 1, purchaseOptionDuration: 1, isActive: 1 });
digitalAssetSchema.index({ bundle: 1, isActive: 1 });
digitalAssetSchema.index({ order: 1, isActive: 1 });
digitalAssetSchema.index({ createdBy: 1 });

export const DigitalAsset = mongoose.model<IDigitalAsset>('DigitalAsset', digitalAssetSchema);
