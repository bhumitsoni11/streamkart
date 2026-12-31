import mongoose, { Schema, Document } from 'mongoose';
import { DURATION_TYPES, DurationType } from '../utils/d2c';

export type LicenseKeyStatus = 'available' | 'reserved' | 'assigned' | 'revoked';

export interface ILicenseKey extends Document {
  product: mongoose.Types.ObjectId;
  purchaseOptionDuration?: DurationType | null;
  encryptedKey: string;
  keyHash: string;
  keyLast4: string;
  status: LicenseKeyStatus;
  reservedByOrder?: mongoose.Types.ObjectId;
  reservedAt?: Date;
  assignedTo?: mongoose.Types.ObjectId;
  assignedOrder?: mongoose.Types.ObjectId;
  assignedEntitlement?: mongoose.Types.ObjectId;
  assignedAt?: Date;
  revokedAt?: Date;
  revokedBy?: mongoose.Types.ObjectId;
  revokedReason?: string;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const licenseKeySchema = new Schema<ILicenseKey>(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    purchaseOptionDuration: {
      type: String,
      enum: DURATION_TYPES,
      default: null,
    },
    encryptedKey: {
      type: String,
      required: true,
      select: false, // Never return encrypted key payload in standard queries
    },
    keyHash: {
      type: String,
      required: true,
      select: false, // HMAC hash used solely for duplicate prevention
    },
    keyLast4: {
      type: String,
      trim: true,
      default: '****',
    },
    status: {
      type: String,
      enum: ['available', 'reserved', 'assigned', 'revoked'],
      default: 'available',
    },
    reservedByOrder: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
    },
    reservedAt: {
      type: Date,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    assignedOrder: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
    },
    assignedEntitlement: {
      type: Schema.Types.ObjectId,
      ref: 'OrderEntitlement',
    },
    assignedAt: {
      type: Date,
    },
    revokedAt: {
      type: Date,
    },
    revokedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    revokedReason: {
      type: String,
      trim: true,
      default: '',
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

// Prevent duplicate license key imports for the same product
licenseKeySchema.index({ product: 1, keyHash: 1 }, { unique: true });
licenseKeySchema.index({ product: 1, status: 1, purchaseOptionDuration: 1, createdAt: 1 });
licenseKeySchema.index({ assignedTo: 1, status: 1 });
licenseKeySchema.index({ assignedOrder: 1 });

export const LicenseKey = mongoose.model<ILicenseKey>('LicenseKey', licenseKeySchema);
