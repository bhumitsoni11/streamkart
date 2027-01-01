import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Cart } from '../models/Cart';
import { Product } from '../models/Product';
import { resolveProductOptionForCheckout } from '../utils/d2c';
import { sendSuccess, sendError } from '../utils/response';

// GET /api/cart
export const getCart = async (req: AuthRequest, res: Response) => {
  try {
    let cart = await Cart.findOne({ user: req.user._id })
      .populate('items.product', 'title slug logo images price originalPrice purchaseOptions category status');

    if (!cart) {
      cart = await Cart.create({ user: req.user._id, items: [] });
    }

    return sendSuccess(res, cart);
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// POST /api/cart/add
export const addToCart = async (req: AuthRequest, res: Response) => {
  try {
    const { productId, selectedDuration, quantity = 1 } = req.body;

    if (!productId) {
      return sendError(res, 'productId is required.', 400);
    }

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      return sendError(res, 'Quantity must be an integer between 1 and 50.', 400);
    }

    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return sendError(res, 'Invalid productId.', 400);
    }
    const product = await Product.findById(productId).lean();
    if (!product || product.status !== 'active') {
      return sendError(res, 'Product is not available.', 404);
    }

    let resolvedDuration = selectedDuration;
    try {
      const option = resolveProductOptionForCheckout(product as any, selectedDuration);
      resolvedDuration = option.durationType;
    } catch (err: any) {
      return sendError(res, err.message, 400);
    }

    let cart = await Cart.findOne({ user: req.user._id });
    const newItem: any = {
      product: productId,
      ...(resolvedDuration ? { selectedDuration: resolvedDuration } : {}),
      quantity: qty,
      addedAt: new Date(),
    };

    if (!cart) {
      cart = await Cart.create({ user: req.user._id, items: [newItem] });
    } else {
      const existingItem = cart.items.find((item) => {
        const sameTarget = item.product?.toString() === productId;
        const sameDuration = (item.selectedDuration || null) === (resolvedDuration || null);
        return sameTarget && sameDuration;
      });

      if (existingItem) {
        return sendError(res, 'Item with this option is already in cart.', 400);
      }

      cart.items.push(newItem);
      await cart.save();
    }

    await cart.populate('items.product', 'title slug logo images price originalPrice purchaseOptions category status');
    return sendSuccess(res, cart, 'Added to cart.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// DELETE /api/cart/remove/:productId
export const removeFromCart = async (req: AuthRequest, res: Response) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return sendError(res, 'Cart not found.', 404);

    const targetId = req.params.productId;
    cart.items = cart.items.filter(
      (item: any) =>
        item._id?.toString() !== targetId &&
        item.product?.toString() !== targetId
    );
    await cart.save();

    await cart.populate('items.product', 'title slug logo images price originalPrice purchaseOptions category status');
    return sendSuccess(res, cart, 'Removed from cart.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};

// DELETE /api/cart/clear
export const clearCart = async (req: AuthRequest, res: Response) => {
  try {
    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) return sendError(res, 'Cart not found.', 404);

    cart.items = [];
    await cart.save();

    return sendSuccess(res, cart, 'Cart cleared.');
  } catch (error: any) {
    return sendError(res, error.message);
  }
};
