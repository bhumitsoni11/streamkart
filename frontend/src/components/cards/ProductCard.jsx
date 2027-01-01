import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiHeart, HiOutlineHeart, HiShoppingCart } from 'react-icons/hi';
import useCart from '../../hooks/useCart';
import useWishlistStore from '../../store/wishlistStore';
import {
  DELIVERY_TYPE_META,
  DURATION_OPTIONS_META,
  getCategoryLabel,
  resolveProductDisplayPricing,
} from '../../utils/catalog';

const ProductCard = ({ product }) => {
  const { addToCart } = useCart();
  const { toggleItem, isInWishlist } = useWishlistStore();
  const liked = isInWishlist(product._id);

  const pricing = resolveProductDisplayPricing(product);
  const isSoldOut = product.status === 'sold' || product.status === 'inactive';
  const thumb = product.images?.[0] || product.logo || '';
  const summary = product.shortDescription || product.description || '';

  const handleQuickAdd = (e) => {
    e.preventDefault();
    if (isSoldOut) return;
    addToCart({
      ...product,
      type: 'product',
      price: pricing.selectedOption ? pricing.selectedOption.price : pricing.startingPrice,
      ...(pricing.selectedOption ? { selectedDuration: pricing.selectedOption.durationType } : {}),
    });
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="group bg-[#16161A] border border-white/[0.08] rounded-[12px] p-4 flex flex-col transition-[border-color,background-color] duration-200 hover:border-[#00C853]/40 hover:bg-[#19191F]"
    >
      {/* Media Box */}
      <div className="relative mb-4">
        <Link to={`/products/${product._id}`} className="block">
          <div className="h-44 rounded-[8px] bg-[#0F0F12] border border-white/[0.06] flex items-center justify-center overflow-hidden p-4">
            {thumb ? (
              <img
                src={thumb}
                alt={product.title}
                loading="lazy"
                decoding="async"
                className="max-h-full max-w-full object-contain rounded-[6px] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
              />
            ) : (
              <span className="text-2xl font-semibold text-[#A1A1AA] font-['Plus_Jakarta_Sans']">
                {product.title?.[0] || 'S'}
              </span>
            )}
          </div>
        </Link>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            toggleItem(product);
          }}
          aria-label={liked ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`absolute top-2.5 right-2.5 h-8 w-8 rounded-[6px] bg-[#16161A]/90 border border-white/[0.1] flex items-center justify-center transition-colors ${
            liked ? 'text-rose-400 border-rose-500/30' : 'text-[#71717A] hover:text-[#F4F4F5]'
          }`}
        >
          {liked ? <HiHeart className="w-4 h-4" /> : <HiOutlineHeart className="w-4 h-4" />}
        </button>
      </div>

      {/* Category & Delivery Type */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-medium text-[#71717A] truncate">
          {getCategoryLabel(product.category)}
        </span>
        <span className="text-[11px] font-mono text-[#A1A1AA] flex-shrink-0">
          {DELIVERY_TYPE_META[pricing.deliveryType]?.split(' ')[0] || 'Digital'}
        </span>
      </div>

      {/* Title & Summary */}
      <Link to={`/products/${product._id}`} className="block mb-1.5">
        <h3 className="text-[15px] font-semibold text-[#F4F4F5] group-hover:text-[#86EFAC] transition-colors line-clamp-1">
          {product.title}
        </h3>
      </Link>

      {summary && (
        <p className="text-xs text-[#A1A1AA] line-clamp-2 mb-3 leading-relaxed">{summary}</p>
      )}

      {/* Duration Tiers Available */}
      {pricing.enabledOptions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          {pricing.enabledOptions.map((opt) => (
            <span
              key={opt.durationType}
              className="px-2 py-0.5 rounded-[4px] bg-[#1F1F26] border border-white/[0.08] text-[11px] font-mono text-[#A1A1AA]"
            >
              {DURATION_OPTIONS_META[opt.durationType]?.label || opt.durationType}
            </span>
          ))}
        </div>
      )}

      {/* Price & Add Action */}
      <div className="mt-auto pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
        <div>
          <span className="block text-[11px] text-[#71717A]">
            {pricing.hasConfigurableOptions ? 'Starting at' : 'Price'}
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-[18px] font-semibold font-mono sk-tabular text-[#F4F4F5]">
              ₹{pricing.startingPrice.toLocaleString('en-IN')}
            </span>
            {pricing.originalPrice && pricing.originalPrice > pricing.startingPrice && (
              <span className="text-xs font-mono sk-tabular text-[#71717A] line-through">
                ₹{pricing.originalPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={isSoldOut}
          aria-label={`Add ${product.title} to cart`}
          className="h-9 px-3 rounded-[8px] bg-[#1F1F26] hover:bg-[#00C853] text-[#F4F4F5] border border-white/10 hover:border-[#00C853] text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <HiShoppingCart className="w-3.5 h-3.5" />
          <span>{isSoldOut ? 'Unavailable' : 'Add'}</span>
        </button>
      </div>
    </motion.div>
  );
};

export default ProductCard;
