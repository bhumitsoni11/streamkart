import { useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  HiArrowLeft,
  HiCheckCircle,
  HiChevronDown,
  HiHeart,
  HiLockClosed,
  HiOutlineHeart,
  HiShieldCheck,
  HiShoppingCart,
} from 'react-icons/hi';
import { useProduct, useProducts } from '../../hooks/useProducts';
import useCart from '../../hooks/useCart';
import useWishlistStore from '../../store/wishlistStore';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';
import ProductCard from '../../components/cards/ProductCard';
import {
  ImageClipReveal,
  MagneticButton,
  MaskedReveal,
  ScrollReveal,
} from '../../components/motion/KineticMotion';
import {
  DELIVERY_TYPE_META,
  DURATION_OPTIONS_META,
  getCategoryLabel,
  resolveProductDisplayPricing,
} from '../../utils/catalog';

const ProductDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, isLoading } = useProduct(id);
  const { addToCart } = useCart();
  const { toggleItem, isInWishlist } = useWishlistStore();

  const product = data?.data;
  const liked = product ? isInWishlist(product._id) : false;

  const [selectedDuration, setSelectedDuration] = useState(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  const pricing = useMemo(
    () => resolveProductDisplayPricing(product, selectedDuration),
    [product, selectedDuration]
  );

  const activeDurationType = pricing.selectedOption?.durationType;
  const activeOptionMeta = activeDurationType ? DURATION_OPTIONS_META[activeDurationType] : null;

  const { data: relatedData } = useProducts(
    product?.category
      ? `category=${encodeURIComponent(product.category)}&limit=4`
      : 'limit=1',
    { enabled: Boolean(product?.category) }
  );
  const relatedProducts = (relatedData?.data || [])
    .filter((p) => p._id !== product?._id)
    .slice(0, 3);

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Spinner size="xl" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-lg mx-auto text-center py-28 px-4 space-y-4">
        <h1 className="text-2xl font-semibold text-[#F4F4F5]">Product not found</h1>
        <p className="text-sm text-[#A1A1AA]">
          This digital product does not exist or is no longer available.
        </p>
        <Link to="/products">
          <Button size="md">Browse catalog</Button>
        </Link>
      </div>
    );
  }

  const gallery =
    Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : product.logo
      ? [product.logo]
      : [];
  const activeImg = gallery[activeImageIdx] || gallery[0] || '';
  const isAvailable = product.status === 'active';

  const handleBuyOrCart = (goToCheckout) => {
    if (!isAvailable) return;
    const itemToAdd = {
      ...product,
      type: 'product',
      price: pricing.displayPrice,
      ...(activeDurationType ? { selectedDuration: activeDurationType } : {}),
      ...(pricing.selectedOption ? { deliveryType: pricing.selectedOption.deliveryType } : {}),
    };
    const added = addToCart(itemToAdd);
    if (added && goToCheckout) {
      navigate('/checkout');
    }
  };

  const faqs = [
    {
      q: 'How do 1 Week, 1 Month, and Lifetime access durations work?',
      a: '1 Week grants 7 full days from payment activation. 1 Month grants one full calendar month from activation in UTC. Lifetime purchases remain active without automatic expiration.',
    },
    {
      q: 'When do digital downloads, license keys, or hosted links unlock?',
      a: 'Entitlements activate atomically after server-side Razorpay payment verification and appear immediately inside My Library.',
    },
    {
      q: 'Are third-party marketplace sellers involved?',
      a: 'No. Every listing in the StreamKart catalog is owned, managed, and fulfilled directly by StreamKart.',
    },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#71717A] flex-wrap">
        <Link
          to="/products"
          className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
        >
          <HiArrowLeft className="w-3.5 h-3.5" />
          <span>Products</span>
        </Link>
        <span>/</span>
        <Link
          to={`/categories/${product.category}`}
          className="hover:text-[#F4F4F5] transition-colors"
        >
          {getCategoryLabel(product.category)}
        </Link>
        <span>/</span>
        <span className="text-[#F4F4F5] font-medium truncate">{product.title}</span>
      </nav>

      {/* Main Split Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Gallery & Technical Specifications */}
        <div className="lg:col-span-7 space-y-6">
          <ImageClipReveal>
            <div className="bg-[#16161A] border border-white/[0.08] rounded-[16px] p-5 sm:p-6 space-y-4">
              <div className="relative h-72 sm:h-96 rounded-[10px] bg-[#0F0F12] border border-white/[0.06] flex items-center justify-center overflow-hidden p-6">
              {activeImg ? (
                <img
                  src={activeImg}
                  alt={product.title}
                  className="max-h-full max-w-full object-contain rounded-[8px]"
                />
              ) : (
                <span className="text-4xl font-semibold text-[#A1A1AA] font-['Plus_Jakarta_Sans']">
                  {product.title?.[0] || 'S'}
                </span>
              )}

              <button
                type="button"
                onClick={() => toggleItem(product)}
                aria-label={liked ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`absolute top-3.5 right-3.5 h-9 w-9 rounded-[8px] bg-[#16161A]/90 border border-white/[0.1] flex items-center justify-center transition-colors ${
                  liked ? 'text-rose-400 border-rose-500/30' : 'text-[#71717A] hover:text-[#F4F4F5]'
                }`}
              >
                {liked ? <HiHeart className="w-4 h-4" /> : <HiOutlineHeart className="w-4 h-4" />}
              </button>
            </div>

            {gallery.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`h-16 w-16 rounded-[8px] bg-[#0F0F12] border p-1.5 flex-shrink-0 overflow-hidden transition-colors ${
                      activeImageIdx === idx
                        ? 'border-[#8B5CF6]'
                        : 'border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <img src={imgUrl} alt="" className="w-full h-full object-contain rounded-[4px]" />
                  </button>
                ))}
              </div>
            )}
            </div>
          </ImageClipReveal>

          {/* Overview & Features */}
          <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-[#F4F4F5]">Overview</h2>
              <p className="text-sm text-[#A1A1AA] mt-2 leading-relaxed whitespace-pre-wrap">
                {product.description || product.shortDescription || 'No additional description provided.'}
              </p>
            </div>

            {Array.isArray(product.features) && product.features.length > 0 && (
              <div className="pt-4 border-t border-white/[0.08]">
                <h3 className="text-sm font-semibold text-[#F4F4F5] mb-3">What is included</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {product.features.map((feat, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 text-xs text-[#A1A1AA] bg-[#0F0F12] border border-white/[0.06] rounded-[8px] p-3"
                    >
                      <HiCheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Access Rules & Requirements */}
            {pricing.selectedOption?.accessRules && (
              <div className="pt-4 border-t border-white/[0.08]">
                <h3 className="text-sm font-semibold text-[#F4F4F5] mb-3">
                  Access & delivery terms
                </h3>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="bg-[#0F0F12] border border-white/[0.06] rounded-[8px] p-3">
                    <dt className="text-[#71717A]">Fulfilment method</dt>
                    <dd className="font-medium text-[#F4F4F5] mt-1">
                      {DELIVERY_TYPE_META[pricing.deliveryType] || pricing.deliveryType}
                    </dd>
                  </div>
                  <div className="bg-[#0F0F12] border border-white/[0.06] rounded-[8px] p-3">
                    <dt className="text-[#71717A]">Download allowance</dt>
                    <dd className="font-mono text-[#F4F4F5] mt-1">
                      {pricing.selectedOption.accessRules.maxDownloads
                        ? `${pricing.selectedOption.accessRules.maxDownloads} downloads`
                        : pricing.deliveryType === 'file'
                        ? 'Unlimited within term'
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="bg-[#0F0F12] border border-white/[0.06] rounded-[8px] p-3 col-span-2 sm:col-span-1">
                    <dt className="text-[#71717A]">License / Terms</dt>
                    <dd className="text-[#F4F4F5] mt-1">
                      {pricing.selectedOption.accessRules.licenseType ||
                        pricing.selectedOption.accessRules.limitations ||
                        'Standard D2C seat'}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          {/* FAQs */}
          <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#F4F4F5]">Frequently asked questions</h2>
            <div className="divide-y divide-white/[0.06]">
              {faqs.map((item, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div key={idx} className="py-3 first:pt-1 last:pb-0">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(open ? -1 : idx)}
                      aria-expanded={open}
                      className="w-full flex items-center justify-between gap-4 text-left text-sm font-medium text-[#F4F4F5]"
                    >
                      <span>{item.q}</span>
                      <HiChevronDown
                        className={`w-4 h-4 text-[#71717A] transition-transform flex-shrink-0 ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <p className="text-xs text-[#A1A1AA] mt-2 leading-relaxed">{item.a}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Sticky Purchase Panel */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-[#16161A] border border-white/[0.1] rounded-[16px] p-6 space-y-6">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-mono text-[#A78BFA]">
                  {getCategoryLabel(product.category)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-[4px] text-[11px] font-mono border ${
                    isAvailable
                      ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/25'
                      : 'bg-rose-500/12 text-rose-400 border-rose-500/25'
                  }`}
                >
                  {isAvailable ? 'Available' : product.status}
                </span>
              </div>

              <MaskedReveal>
                <h1 className="text-2xl font-semibold text-[#F4F4F5]">{product.title}</h1>
              </MaskedReveal>
              {product.shortDescription && (
                <p className="text-sm text-[#A1A1AA] mt-1.5">{product.shortDescription}</p>
              )}
            </div>

            {/* Selected Price Header */}
            <div className="pb-5 border-b border-white/[0.08] flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-semibold font-mono sk-tabular text-[#F4F4F5]">
                ₹{pricing.displayPrice.toLocaleString('en-IN')}
              </span>
              {pricing.originalPrice && pricing.originalPrice > pricing.displayPrice && (
                <span className="text-sm font-mono sk-tabular text-[#71717A] line-through">
                  ₹{pricing.originalPrice.toLocaleString('en-IN')}
                </span>
              )}
              {activeOptionMeta && (
                <span className="text-xs font-mono text-[#A1A1AA] ml-auto">
                  / {activeOptionMeta.label}
                </span>
              )}
            </div>

            {/* Configurable Duration Tiers */}
            {pricing.hasConfigurableOptions && (
              <div className="space-y-3">
                <label className="text-xs font-medium text-[#A1A1AA] block">
                  Select access duration
                </label>
                <div className="space-y-2">
                  {pricing.enabledOptions.map((opt) => {
                    const selected = opt.durationType === activeDurationType;
                    const meta = DURATION_OPTIONS_META[opt.durationType];
                    return (
                      <button
                        key={opt.durationType}
                        type="button"
                        onClick={() => setSelectedDuration(opt.durationType)}
                        className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-[10px] border text-left transition-colors ${
                          selected
                            ? 'bg-[#7C3AED]/15 border-[#8B5CF6]'
                            : 'bg-[#0F0F12] border-white/[0.08] hover:border-white/20'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#F4F4F5]">
                              {meta?.label || opt.durationType}
                            </span>
                            <span className="text-[11px] font-mono text-[#71717A]">
                              {DELIVERY_TYPE_META[opt.deliveryType] || opt.deliveryType}
                            </span>
                          </div>
                          <p className="text-xs text-[#71717A] mt-0.5">{meta?.detail}</p>
                        </div>

                        <span className="font-mono sk-tabular text-sm font-semibold text-[#F4F4F5] flex-shrink-0">
                          ₹{Number(opt.price).toLocaleString('en-IN')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3">
              <MagneticButton className="flex-1">
                <Button
                  size="lg"
                  variant="primary"
                  className="w-full"
                  disabled={!isAvailable}
                  onClick={() => handleBuyOrCart(true)}
                >
                  {isAvailable ? 'Buy now' : 'Currently unavailable'}
                </Button>
              </MagneticButton>
              <Button
                size="lg"
                variant="secondary"
                className="flex-1"
                disabled={!isAvailable}
                onClick={() => handleBuyOrCart(false)}
              >
                <HiShoppingCart className="w-4 h-4" />
                <span>Add to cart</span>
              </Button>
            </div>

            <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center gap-4 text-xs text-[#71717A]">
              <span className="inline-flex items-center gap-1.5">
                <HiLockClosed className="w-3.5 h-3.5 text-[#A78BFA]" />
                Razorpay verified checkout
              </span>
              <span className="inline-flex items-center gap-1.5">
                <HiShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Delivered in My Library
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="pt-8 border-t border-white/[0.08] space-y-6">
          <h2 className="text-xl font-semibold text-[#F4F4F5]">Related digital products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {relatedProducts.map((item, idx) => (
              <ScrollReveal key={item._id} delay={idx * 0.06}>
                <ProductCard product={item} />
              </ScrollReveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default ProductDetail;
