import useCartStore from '../store/cartStore';
import toast from 'react-hot-toast';
import useAuthStore from '../store/authStore';
import { useNavigate } from 'react-router-dom';

const useCart = () => {
  const { items, addItem, removeItem, clearCart, getTotal, getItemCount } = useCartStore();
  const { isAuthenticated } = useAuthStore();
  const navigate = useNavigate();

  const handleAddToCart = (product) => {
    if (!isAuthenticated) {
      toast.error('Please sign in to purchase products');
      navigate('/login');
      return false;
    }
    const targetDuration = product.selectedDuration || 'default';
    const exists = items.find(
      (item) =>
        item._id === product._id &&
        (item.selectedDuration || 'default') === targetDuration
    );
    if (exists) {
      toast('Item is already in your cart');
      return true;
    }
    addItem(product);
    toast.success('Added to cart');
    return true;
  };

  const handleRemoveFromCart = (productId, selectedDuration) => {
    removeItem(productId, selectedDuration);
    toast.success('Removed from cart');
  };

  return {
    items,
    total: getTotal(),
    itemCount: getItemCount(),
    addToCart: handleAddToCart,
    removeFromCart: handleRemoveFromCart,
    clearCart,
  };
};

export default useCart;
