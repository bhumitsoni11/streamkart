import { useState, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  HiArrowLeft,
  HiCheckCircle,
  HiCollection,
  HiLockClosed,
  HiShieldCheck,
  HiShoppingCart,
} from 'react-icons/hi';
import api from '../../services/api';
import Button from '../../components/ui/Button';
import Spinner from '../../components/ui/Spinner';
import useCart from '../../hooks/useCart';
import { DURATION_OPTIONS_META, getCategoryLabel } from '../../utils/catalog';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';

const BundleDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const [selectedDuration, setSelectedDuration] = useState(null);

  const { data: bundleRes, isLoading } = useQuery({
    queryKey: ['bundle', id],
    queryFn: async () => await api.get(`/bundles/${id}`),
    enabled: Boolean(id),
  });

  const bundle = bundleRes?.data || bundleRes;

  const enabledOptions = useMemo(() => {
    if (!Array.isArray(bundle?.purchaseOptions)) return [];
    return bundle.purchaseOptions.filter((o) => o.enabled !== false);
  }, [bundle]);

  const activeOption = useMemo(() => {
    if (enabledOptions.length === 0) return null;
    if (selectedDuration) {
      const matched = enabledOptions.find((o) => o.durationType === selectedDuration);
      if (matched) return matched;
    }
    return enabledOptions.reduce(
      (min, cur) => (Number(cur.price) < Number(min.price) ? cur : min),
      enabledOptions[0]
    );
  }, [enabledOptions, selectedDuration]);

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Spinner size="xl" />
      </div>
    );
  }

  if (!bundle || !bundle._id) {
    return (
      <div className="max-w-lg mx-auto text-center py-28 px-4 space-y-4">
        <h1 className="text-2xl font-semibold text-[#F4F4F5]">Bundle not found</h1>
        <p className="text-sm text-[#A1A1AA]">This bundle may have been disabled or removed.</p>
        <Link to="/bundles">
          <Button size="md">Back to bundles</Button>
        </Link>
      </div>
    );
  }

  const displayPrice = activeOption
    ? Number(activeOption.price)
    : Number(bundle.bundlePrice || 0);
  const originalPrice = activeOption?.originalPrice
    ? Number(activeOption.originalPrice)
    : Number(bundle.originalPrice || 0);
  const savingsAmount = originalPrice > displayPrice ? originalPrice - displayPrice : 0;
  const savingsPercent =
    savingsAmount > 0 && originalPrice > 0
      ? Math.round((savingsAmount / originalPrice) * 100)
      : 0;

  const d2cItems = Array.isArray(bundle.includedProducts) ? bundle.includedProducts : [];
  const legacyItems = Array.isArray(bundle.products) ? bundle.products : [];
  const isAvailable = bundle.status === 'active' && bundle.enabled !== false;

  const handleCheckout = () => {
    if (!isAvailable) return;
    navigate('/checkout', {
      state: {
        bundleId: bundle._id,
        ...(activeOption ? { selectedDuration: activeOption.durationType } : {}),
      },
    });
  };

  const handleAddToCart = () => {
    if (!isAvailable) return;
    addToCart({
      ...bundle,
      type: 'bundle',
      isBundle: true,
      price: displayPrice,
      ...(activeOption ? { selectedDuration: activeOption.durationType } : {}),
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#71717A]">
        <Link
          to="/bundles"
          className="inline-flex items-center gap-1 text-[#A1A1AA] hover:text-[#F4F4F5]"
        >
          <HiArrowLeft className="w-3.5 h-3.5" />
          <span>Bundles</span>
        </Link>
        <span>/</span>
        <span className="text-[#F4F4F5] font-medium truncate">{bundle.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left: Included Products & Overview */}
        <div className="lg:col-span-7 space-y-6">
          <ScrollReveal>
            <div className="bg-[#16161A] border border-white/[0.08] rounded-[16px] p-6 space-y-4">
              <span className="text-xs font-mono text-[#A78BFA]">
                {getCategoryLabel(bundle.category)}
              </span>
              <MaskedReveal>
                <h1 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">{bundle.title}</h1>
              </MaskedReveal>
              {bundle.description && (
                <p className="text-sm text-[#A1A1AA] leading-relaxed whitespace-pre-wrap">
                  {bundle.description}
                </p>
              )}
            </div>
          </ScrollReveal>

          <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#F4F4F5]">
              Included products ({d2cItems.length || legacyItems.length})
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {d2cItems.length > 0
                ? d2cItems.map((entry, idx) => {
                    const pid = entry.product?._id || entry.product;
                    const title = entry.product?.title || entry.titleSnapshot || `Included Item ${idx + 1}`;
                    return (
                      <Link
                        key={pid || idx}
                        to={pid ? `/products/${pid}` : '#'}
                        className="p-4 rounded-[10px] bg-[#0F0F12] border border-white/[0.08] hover:border-white/20 flex items-center gap-3 transition-colors"
                      >
                        <div className="h-10 w-10 rounded-[8px] bg-[#1F1F26] border border-white/[0.08] flex items-center justify-center text-[#A78BFA] flex-shrink-0">
                          <HiCollection className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#F4F4F5] truncate">{title}</p>
                          <p className="text-xs text-[#71717A] mt-0.5">
                            Entitlement activates automatically
                          </p>
                        </div>
                      </Link>
                    );
                  })
                : legacyItems.map((entry, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-[10px] bg-[#0F0F12] border border-white/[0.08] flex items-center gap-3"
                    >
                      <HiCheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#F4F4F5] truncate">
                          {entry.masterProduct?.name || `Bundle item ${idx + 1}`}
                        </p>
                        <p className="text-xs text-[#71717A]">{entry.duration || 'Standard'}</p>
                      </div>
                    </div>
                  ))}
            </div>
          </div>
        </div>

        {/* Right Sticky Purchase Card */}
        <div className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-[#16161A] border border-white/[0.1] rounded-[16px] p-6 space-y-6">
            <div className="pb-5 border-b border-white/[0.08] space-y-2">
              <div className="flex items-baseline gap-3">
                <span className="text-3xl sm:text-4xl font-semibold font-mono sk-tabular text-[#F4F4F5]">
                  ₹{displayPrice.toLocaleString('en-IN')}
                </span>
                {savingsAmount > 0 && (
                  <span className="text-sm font-mono sk-tabular text-[#71717A] line-through">
                    ₹{originalPrice.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
              {savingsAmount > 0 && (
                <p className="text-xs font-mono text-emerald-400">
                  Save ₹{savingsAmount.toLocaleString('en-IN')} ({savingsPercent}%) vs combined individual prices
                </p>
              )}
            </div>

            {enabledOptions.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-medium text-[#A1A1AA] block">
                  Select bundle duration
                </span>
                {enabledOptions.map((opt) => {
                  const selected = activeOption?.durationType === opt.durationType;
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
                        <span className="text-sm font-semibold text-[#F4F4F5] block">
                          {meta?.label || opt.durationType}
                        </span>
                        <span className="text-xs text-[#71717A]">{meta?.detail}</span>
                      </div>
                      <span className="font-mono sk-tabular text-sm font-semibold text-[#F4F4F5]">
                        ₹{Number(opt.price).toLocaleString('en-IN')}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                size="lg"
                variant="primary"
                className="flex-1"
                disabled={!isAvailable}
                onClick={handleCheckout}
              >
                {isAvailable ? 'Buy bundle now' : 'Currently unavailable'}
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="flex-1"
                disabled={!isAvailable}
                onClick={handleAddToCart}
              >
                <HiShoppingCart className="w-4 h-4" />
                <span>Add to cart</span>
              </Button>
            </div>

            <div className="pt-4 border-t border-white/[0.08] flex flex-wrap gap-4 text-xs text-[#71717A]">
              <span className="inline-flex items-center gap-1.5">
                <HiLockClosed className="w-3.5 h-3.5 text-[#A78BFA]" />
                Razorpay verified checkout
              </span>
              <span className="inline-flex items-center gap-1.5">
                <HiShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Resilient per-product fulfilment
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BundleDetail;
