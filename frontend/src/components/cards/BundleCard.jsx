import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiHeart, HiOutlineHeart, HiShoppingCart } from 'react-icons/hi';
import useCart from '../../hooks/useCart';
import useWishlistStore from '../../store/wishlistStore';
import { DURATION_OPTIONS_META, getCategoryLabel } from '../../utils/catalog';

const BundleCard = ({ bundle }) => {
  const { addToCart } = useCart();
  const { toggleItem, isInWishlist } = useWishlistStore();
  const liked = isInWishlist(bundle._id);

  const enabledOptions = Array.isArray(bundle.purchaseOptions)
    ? bundle.purchaseOptions.filter((o) => o.enabled !== false)
    : [];
  const defaultOption =
    enabledOptions.length > 0
      ? enabledOptions.reduce((min, cur) => (Number(cur.price) < Number(min.price) ? cur : min), enabledOptions[0])
      : null;

  const displayPrice = defaultOption ? Number(defaultOption.price) : Number(bundle.bundlePrice || 0);
  const originalPrice = defaultOption?.originalPrice
    ? Number(defaultOption.originalPrice)
    : Number(bundle.originalPrice || 0);
  const hasRealSavings = originalPrice > displayPrice && displayPrice >= 0;
  const savingsPercent = hasRealSavings ? Math.round(((originalPrice - displayPrice) / originalPrice) * 100) : 0;

  const itemCount =
    (Array.isArray(bundle.includedProducts) && bundle.includedProducts.length) ||
    (Array.isArray(bundle.products) && bundle.products.length) ||
    0;
  const coverImage = bundle.thumbnail || bundle.images?.[0] || bundle.bannerImage || '';

  const handleQuickAdd = (e) => {
    e.preventDefault();
    addToCart({
      ...bundle,
      type: 'bundle',
      isBundle: true,
      price: displayPrice,
      ...(defaultOption ? { selectedDuration: defaultOption.durationType } : {}),
    });
  };

  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="group bg-[#16161A] border border-white/[0.08] rounded-[12px] p-5 flex flex-col transition-[border-color,background-color] duration-200 hover:border-[#00C853]/40 hover:bg-[#19191F]"
    >
      <div className="relative mb-4">
        <Link to={`/bundles/${bundle._id}`} className="block">
          <div className="h-44 rounded-[8px] bg-[#0F0F12] border border-white/[0.06] flex items-center justify-center overflow-hidden p-4">
            {coverImage ? (
              <img
                src={coverImage}
                alt={bundle.title}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover rounded-[6px] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
              />
            ) : (
              <div className="text-center space-y-1">
                <span className="text-xs font-mono text-[#4ADE80] block">Curated Bundle</span>
                <span className="text-xl font-semibold text-[#F4F4F5]">
                  {itemCount} Included Products
                </span>
              </div>
            )}
          </div>
        </Link>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            toggleItem(bundle);
          }}
          aria-label={liked ? 'Remove from wishlist' : 'Save to wishlist'}
          className={`absolute top-2.5 right-2.5 h-8 w-8 rounded-[6px] bg-[#16161A]/90 border border-white/[0.1] flex items-center justify-center transition-colors ${
            liked ? 'text-rose-400 border-rose-500/30' : 'text-[#71717A] hover:text-[#F4F4F5]'
          }`}
        >
          {liked ? <HiHeart className="w-4 h-4" /> : <HiOutlineHeart className="w-4 h-4" />}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="text-[11px] font-medium text-[#71717A] truncate">
          {getCategoryLabel(bundle.category)}
        </span>
        <span className="text-[11px] font-mono text-[#A1A1AA]">
          {itemCount} {itemCount === 1 ? 'item' : 'items'}
        </span>
      </div>

      <Link to={`/bundles/${bundle._id}`} className="block mb-1.5">
        <h3 className="text-[15px] font-semibold text-[#F4F4F5] group-hover:text-[#86EFAC] transition-colors line-clamp-1">
          {bundle.title}
        </h3>
      </Link>

      {bundle.description && (
        <p className="text-xs text-[#A1A1AA] line-clamp-2 mb-3 leading-relaxed">
          {bundle.description}
        </p>
      )}

      {enabledOptions.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          {enabledOptions.map((opt) => (
            <span
              key={opt.durationType}
              className="px-2 py-0.5 rounded-[4px] bg-[#1F1F26] border border-white/[0.08] text-[11px] font-mono text-[#A1A1AA]"
            >
              {DURATION_OPTIONS_META[opt.durationType]?.label || opt.durationType}
            </span>
          ))}
        </div>
      )}

      <div className="mt-auto pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[18px] font-semibold font-mono sk-tabular text-[#F4F4F5]">
              ₹{displayPrice.toLocaleString('en-IN')}
            </span>
            {hasRealSavings && (
              <span className="text-xs font-mono sk-tabular text-[#71717A] line-through">
                ₹{originalPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>
          {hasRealSavings && savingsPercent > 0 && (
            <span className="text-[11px] font-mono text-emerald-400">
              Save {savingsPercent}%
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleQuickAdd}
          className="h-9 px-3 rounded-[8px] bg-[#1F1F26] hover:bg-[#00C853] text-[#F4F4F5] border border-white/10 hover:border-[#00C853] text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
        >
          <HiShoppingCart className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </div>
    </motion.div>
  );
};

export default BundleCard;
