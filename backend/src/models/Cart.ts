import mongoose, { Schema, Document } from 'mongoose';
import { DURATION_TYPES, DurationType } from '../utils/d2c';

export interface ICartItem {
  product?: mongoose.Types.ObjectId;
  bundle?: mongoose.Types.ObjectId;
  selectedDuration?: DurationType;
  quantity: number;
  addedAt?: Date;
}

export interface ICart extends Document {
  user: mongoose.Types.ObjectId;
  items: ICartItem[];
  createdAt: Date;
  updatedAt: Date;
}

const cartSchema = new Schema<ICart>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    items: [
      {
        product: {
          type: Schema.Types.ObjectId,
          ref: 'Product',
        },
        bundle: {
          type: Schema.Types.ObjectId,
          ref: 'Bundle',
        },
        selectedDuration: {
          type: String,
          enum: DURATION_TYPES,
        },
        quantity: {
          type: Number,
          default: 1,
          min: 1,
          max: 50,
        },
        addedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

export const Cart = mongoose.model<ICart>('Cart', cartSchema);
