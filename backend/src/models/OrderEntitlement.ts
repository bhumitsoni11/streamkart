import mongoose, { Schema, Document } from 'mongoose';
import { DELIVERY_TYPES, DeliveryType, DURATION_TYPES, DurationType } from '../utils/d2c';

export type EntitlementStatus = 'pending' | 'active' | 'expired' | 'revoked' | 'refunded';

export interface IOrderEntitlement extends Document {
  user: mongoose.Types.ObjectId;
  order: mongoose.Types.ObjectId;
  product: mongoose.Types.ObjectId;
  bundle?: mongoose.Types.ObjectId;
  purchaseOption: DurationType;
  deliveryType: DeliveryType;
  startsAt: Date;
  expiresAt: Date | null;
  status: EntitlementStatus;
  fulfilmentError?: string;
  maxDownloads: number | null;
  downloadsUsed: number;
  licenseKey?: mongoose.Types.ObjectId;
  assets: mongoose.Types.ObjectId[];
  activatedBy: 'payment_verification' | 'admin_grant';
  grantedByAdmin?: mongoose.Types.ObjectId;
  revokedAt?: Date;
  revokedBy?: mongoose.Types.ObjectId;
  revocationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderEntitlementSchema = new Schema<IOrderEntitlement>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    bundle: {
      type: Schema.Types.ObjectId,
      ref: 'Bundle',
    },
    purchaseOption: {
      type: String,
      enum: DURATION_TYPES,
      required: true,
    },
    deliveryType: {
      type: String,
      enum: DELIVERY_TYPES,
      required: true,
    },
    startsAt: {
      type: Date,
      required: true,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'active', 'expired', 'revoked', 'refunded'],
      default: 'active',
    },
    fulfilmentError: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    maxDownloads: {
      type: Number,
      min: 1,
      default: null,
    },
    downloadsUsed: {
      type: Number,
      min: 0,
      default: 0,
    },
    licenseKey: {
      type: Schema.Types.ObjectId,
      ref: 'LicenseKey',
    },
    assets: {
      type: [{ type: Schema.Types.ObjectId, ref: 'DigitalAsset' }],
      default: [],
    },
    activatedBy: {
      type: String,
      enum: ['payment_verification', 'admin_grant'],
      required: true,
    },
    grantedByAdmin: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    revokedAt: {
      type: Date,
    },
    revokedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    revocationReason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate entitlement creation for the same order + product purchase
orderEntitlementSchema.index({ order: 1, product: 1 }, { unique: true });
orderEntitlementSchema.index({ user: 1, status: 1, expiresAt: 1 });
orderEntitlementSchema.index({ product: 1, status: 1 });

export const OrderEntitlement = mongoose.model<IOrderEntitlement>(
  'OrderEntitlement',
  orderEntitlementSchema
);
