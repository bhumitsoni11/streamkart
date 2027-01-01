import { Link } from 'react-router-dom';
import { HiOutlineHeart, HiOutlineShoppingCart, HiOutlineTrash } from 'react-icons/hi';
import useWishlistStore from '../../store/wishlistStore';
import useCartStore from '../../store/cartStore';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import Badge from '../../components/ui/Badge';
import { DURATION_OPTIONS_META, getCategoryLabel, resolveProductDisplayPricing } from '../../utils/catalog';
import toast from 'react-hot-toast';

const Wishlist = () => {
  const { items, removeItem } = useWishlistStore();
  const { addItem } = useCartStore();

  const handleAddToCart = (product) => {
    const isBundle = Boolean(product.bundlePrice || product.includedProducts);
    const pricing = resolveProductDisplayPricing(product);
    addItem({
      ...product,
      type: isBundle ? 'bundle' : 'product',
      price: pricing.price,
      selectedDuration: pricing.defaultOption?.durationType,
      deliveryType: pricing.defaultOption?.deliveryType || product.deliveryType,
    });
    removeItem(product._id);
    toast.success('Moved to cart');
  };

  if (items.length === 0) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center p-4">
        <EmptyState
          icon={HiOutlineHeart}
          title="Your wishlist is empty"
          description="Bookmark digital products and curated bundles you want to purchase later."
          action={
            <Link to="/products">
              <Button size="lg">Browse Catalog</Button>
            </Link>
          }
          className="max-w-lg w-full"
        />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex items-end justify-between pb-6 mb-8 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1.5">Saved Items</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">My Wishlist</h1>
        </div>
        <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">{items.length} saved</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {items.map((product) => {
          const isBundle = Boolean(product.bundlePrice || product.includedProducts);
          const pricing = resolveProductDisplayPricing(product);
          const imgSrc = product.logo || product.thumbnail || product.images?.[0];

          return (
            <div
              key={product._id}
              className="bg-[#16161A] border border-white/[0.08] hover:border-white/[0.16] rounded-xl overflow-hidden flex flex-col transition-colors"
            >
              <div className="relative aspect-[16/10] bg-[#0F0F12] border-b border-white/[0.06] overflow-hidden">
                {imgSrc ? (
                  <img src={imgSrc} alt={product.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#8B5CF6] text-3xl font-bold font-mono">
                    {product.title?.charAt(0)}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => removeItem(product._id)}
                  aria-label="Remove from wishlist"
                  className="absolute top-3 right-3 p-2 bg-[#0A0A0C]/85 border border-white/[0.1] rounded-lg text-[#A1A1AA] hover:text-[#EF4444] transition-colors"
                >
                  <HiOutlineTrash className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 flex flex-col flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#71717A]">
                    {isBundle ? 'Bundle' : getCategoryLabel(product.category)}
                  </span>
                  {pricing.defaultOption?.durationType && (
                    <Badge variant="neutral" size="sm">
                      {DURATION_OPTIONS_META[pricing.defaultOption.durationType]?.shortLabel || 'Access'}
                    </Badge>
                  )}
                </div>

                <Link
                  to={isBundle ? `/bundles/${product._id}` : `/products/${product._id}`}
                  className="font-semibold text-[#F4F4F5] text-base hover:text-[#A78BFA] transition-colors line-clamp-1 mb-1.5"
                >
                  {product.title}
                </Link>

                <p className="text-xs text-[#A1A1AA] line-clamp-2 mb-4 flex-1">
                  {product.shortDescription || product.description}
                </p>

                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between gap-3">
                  <div>
                    <span className="text-xs text-[#71717A] block">
                      {pricing.optionCount > 1 ? 'From' : 'Price'}
                    </span>
                    <span className="text-base font-bold text-[#F4F4F5] font-mono tabular-nums">
                      ₹{pricing.price.toLocaleString()}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleAddToCart(product)}
                  >
                    <HiOutlineShoppingCart className="w-4 h-4" /> Move to Cart
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default Wishlist;
