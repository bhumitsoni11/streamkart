import mongoose, { Schema, Document } from 'mongoose';

export type PaymentTransactionProvider = 'razorpay' | 'wallet' | 'coupon' | 'upi';
export type PaymentTransactionStatus =
  | 'created'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'partially_refunded'
  | 'refunded';
export type SignatureVerificationStatus = 'pending' | 'verified' | 'failed' | 'not_applicable';

export interface IRefundRecord {
  refundId: string;
  idempotencyKey?: string;
  amount: number;
  currency: string;
  status: 'pending' | 'processed' | 'failed';
  speed?: string;
  reason?: string;
  initiatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
}

export interface IPaymentTransaction extends Document {
  user: mongoose.Types.ObjectId;
  order: mongoose.Types.ObjectId;
  provider: PaymentTransactionProvider;
  providerOrderId?: string;
  providerPaymentId?: string;
  amount: number;
  refundedAmount: number;
  currency: string;
  status: PaymentTransactionStatus;
  signatureVerificationStatus: SignatureVerificationStatus;
  webhookEventId?: string;
  processedWebhookEvents: string[];
  lastRefundId?: string;
  refunds: IRefundRecord[];
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const refundRecordSchema = new Schema<IRefundRecord>(
  {
    refundId: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, trim: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, default: 'INR', uppercase: true, trim: true },
    status: { type: String, enum: ['pending', 'processed', 'failed'], default: 'pending' },
    speed: { type: String, trim: true },
    reason: { type: String, trim: true, maxlength: 500 },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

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
    refundedAmount: {
      type: Number,
      default: 0,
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
      enum: ['created', 'authorized', 'captured', 'failed', 'partially_refunded', 'refunded'],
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
    processedWebhookEvents: {
      type: [String],
      default: [],
    },
    lastRefundId: {
      type: String,
      trim: true,
    },
    refunds: {
      type: [refundRecordSchema],
      default: [],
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
paymentTransactionSchema.index({ processedWebhookEvents: 1 });
paymentTransactionSchema.index({ 'refunds.refundId': 1 }, { sparse: true });

export const PaymentTransaction = mongoose.model<IPaymentTransaction>(
  'PaymentTransaction',
  paymentTransactionSchema
);
