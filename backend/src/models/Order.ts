import mongoose, { Schema, Document } from 'mongoose';
import { DELIVERY_TYPES, DeliveryType, DURATION_TYPES, DurationType } from '../utils/d2c';

export interface IOrderItemSnapshot {
  product?: mongoose.Types.ObjectId;
  bundle?: mongoose.Types.ObjectId;
  titleSnapshot: string;
  durationType: DurationType;
  deliveryType: DeliveryType;
  quantity: number;
  unitPriceSnapshot: number;
  originalUnitPriceSnapshot?: number;
}

export interface IOrderPriceSnapshot {
  unitPrice: number;
  originalUnitPrice?: number;
  subtotal: number;
  discountAmount: number;
  finalAmount: number;
  currency: string;
  capturedAt: Date;
}

export interface IOrderDiscountSnapshot {
  couponId?: mongoose.Types.ObjectId;
  code?: string;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  discountAmount: number;
}

export interface IOrder extends Document {
  user: mongoose.Types.ObjectId;
  product?: mongoose.Types.ObjectId;
  bundle?: mongoose.Types.ObjectId;
  seller?: mongoose.Types.ObjectId;
  orderType: 'product' | 'bundle' | 'legacy';
  selectedDuration?: DurationType;
  quantity: number;
  currency: string;
  items?: IOrderItemSnapshot[];
  priceSnapshot?: IOrderPriceSnapshot;
  discountSnapshot?: IOrderDiscountSnapshot;
  purchaseMetadata?: {
    source?: string;
    userAgent?: string;
    ipHash?: string;
  };
  deliveryAssets?: mongoose.Types.ObjectId[];
  isLegacy: boolean;
  amount: number;
  paymentMethod: 'upi' | 'razorpay' | 'coupon' | 'wallet';
  paymentStatus:
    | 'pending'
    | 'pending_verification'
    | 'payment_verified'
    | 'paid'
    | 'payment_rejected'
    | 'failed'
    | 'refunded'
    | 'not_required';
  orderStatus: 'placed' | 'preparing' | 'delivered' | 'completed' | 'cancelled';
  paymentId: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  refundStatus?: 'none' | 'pending' | 'partial' | 'refunded' | 'failed';
  refundedAmount?: number;
  originalAmount?: number;
  couponCode?: string;
  couponId?: mongoose.Types.ObjectId;
  discountAmount?: number;
  finalAmount?: number;
  sessionId?: string;
  credentials?: {
    email?: string;
    password?: string;
    notes?: string;
  };
  timeline: {
    status: string;
    date: Date;
  }[];
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSnapshotSchema = new Schema<IOrderItemSnapshot>(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product' },
    bundle: { type: Schema.Types.ObjectId, ref: 'Bundle' },
    titleSnapshot: { type: String, required: true },
    durationType: { type: String, enum: DURATION_TYPES, required: true },
    deliveryType: { type: String, enum: DELIVERY_TYPES, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceSnapshot: { type: Number, required: true, min: 0 },
    originalUnitPriceSnapshot: { type: Number, min: 0 },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: 'Product',
      required: false,
    },
    bundle: {
      type: Schema.Types.ObjectId,
      ref: 'Bundle',
    },
    seller: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    orderType: {
      type: String,
      enum: ['product', 'bundle', 'legacy'],
      default: 'product',
    },
    selectedDuration: {
      type: String,
      enum: DURATION_TYPES,
    },
    quantity: {
      type: Number,
      min: 1,
      default: 1,
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true,
    },
    items: {
      type: [orderItemSnapshotSchema],
      default: undefined,
    },
    priceSnapshot: {
      unitPrice: { type: Number, min: 0 },
      originalUnitPrice: { type: Number, min: 0 },
      subtotal: { type: Number, min: 0 },
      discountAmount: { type: Number, min: 0 },
      finalAmount: { type: Number, min: 0 },
      currency: { type: String, default: 'INR' },
      capturedAt: { type: Date },
    },
    discountSnapshot: {
      couponId: { type: Schema.Types.ObjectId, ref: 'Coupon' },
      code: { type: String },
      discountType: { type: String, enum: ['percentage', 'fixed'] },
      discountValue: { type: Number },
      discountAmount: { type: Number, min: 0 },
    },
    purchaseMetadata: {
      source: { type: String, trim: true },
      userAgent: { type: String, trim: true },
      ipHash: { type: String, trim: true },
    },
    deliveryAssets: {
      type: [{ type: Schema.Types.ObjectId, ref: 'DigitalAsset' }],
      default: [],
    },
    isLegacy: {
      type: Boolean,
      default: false,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      enum: ['upi', 'razorpay', 'coupon', 'wallet'],
      required: true,
      default: 'wallet',
    },
    paymentStatus: {
      type: String,
      enum: [
        'pending',
        'pending_verification',
        'payment_verified',
        'paid',
        'payment_rejected',
        'failed',
        'refunded',
        'not_required',
      ],
      default: 'pending',
    },
    orderStatus: {
      type: String,
      enum: ['placed', 'preparing', 'delivered', 'completed', 'cancelled'],
      default: 'placed',
    },
    originalAmount: { type: Number },
    couponCode: { type: String },
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon' },
    discountAmount: { type: Number },
    finalAmount: { type: Number },
    paymentId: {
      type: String,
      default: '',
    },
    razorpayOrderId: {
      type: String,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      trim: true,
    },
    refundStatus: {
      type: String,
      enum: ['none', 'pending', 'partial', 'refunded', 'failed'],
      default: 'none',
    },
    refundedAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    sessionId: {
      type: String,
    },
    credentials: {
      email: String,
      password: String,
      notes: String,
    },
    timeline: [
      {
        status: String,
        date: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ seller: 1, paymentStatus: 1, createdAt: -1 });
orderSchema.index({ orderType: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1 });
orderSchema.index({ orderStatus: 1 });
orderSchema.index(
  { razorpayOrderId: 1 },
  { sparse: true }
);
orderSchema.index(
  { razorpayPaymentId: 1 },
  { sparse: true }
);

export const Order = mongoose.model<IOrder>('Order', orderSchema);
