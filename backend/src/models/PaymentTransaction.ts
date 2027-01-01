import mongoose, { Schema, Document } from 'mongoose';

export type PaymentTransactionProvider = 'razorpay' | 'wallet' | 'coupon' | 'upi';
export type PaymentTransactionStatus = 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
export type SignatureVerificationStatus = 'pending' | 'verified' | 'failed' | 'not_applicable';

export interface IPaymentTransaction extends Document {
  user: mongoose.Types.ObjectId;
  order: mongoose.Types.ObjectId;
  provider: PaymentTransactionProvider;
  providerOrderId?: string;
  providerPaymentId?: string;
  amount: number;
  currency: string;
  status: PaymentTransactionStatus;
  signatureVerificationStatus: SignatureVerificationStatus;
  webhookEventId?: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const paymentTransactionSchema = new Schema<IPaymentTransaction>(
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
    provider: {
      type: String,
      enum: ['razorpay', 'wallet', 'coupon', 'upi'],
      required: true,
      default: 'razorpay',
    },
    providerOrderId: {
      type: String,
      trim: true,
    },
    providerPaymentId: {
      type: String,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
      uppercase: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['created', 'authorized', 'captured', 'failed', 'refunded'],
      default: 'created',
    },
    signatureVerificationStatus: {
      type: String,
      enum: ['pending', 'verified', 'failed', 'not_applicable'],
      default: 'pending',
    },
    webhookEventId: {
      type: String,
      trim: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

paymentTransactionSchema.index(
  { providerOrderId: 1 },
  { unique: true, partialFilterExpression: { providerOrderId: { $type: 'string', $gt: '' } } }
);
paymentTransactionSchema.index(
  { providerPaymentId: 1 },
  { unique: true, partialFilterExpression: { providerPaymentId: { $type: 'string', $gt: '' } } }
);
paymentTransactionSchema.index(
  { webhookEventId: 1 },
  { unique: true, partialFilterExpression: { webhookEventId: { $type: 'string', $gt: '' } } }
);
paymentTransactionSchema.index({ order: 1, status: 1 });
paymentTransactionSchema.index({ user: 1, createdAt: -1 });

export const PaymentTransaction = mongoose.model<IPaymentTransaction>(
  'PaymentTransaction',
  paymentTransactionSchema
);
