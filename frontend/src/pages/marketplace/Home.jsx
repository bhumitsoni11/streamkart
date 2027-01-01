import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  HiArrowRight,
  HiCheckCircle,
  HiDocumentDownload,
  HiKey,
  HiLink,
  HiShieldCheck,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import SearchBar from '../../components/ui/SearchBar';
import ProductCard from '../../components/cards/ProductCard';
import BundleCard from '../../components/cards/BundleCard';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { useProducts } from '../../hooks/useProducts';
import { getPublicStats } from '../../services/public.service';
import api from '../../services/api';
import { getCategoryMeta, PLANNED_SERVICES } from '../../utils/catalog';
import {
  KineticMarquee,
  MaskedReveal,
  ParallaxContainer,
  ScrollReveal,
} from '../../components/motion/KineticMotion';

const HERO_PREVIEW_TIERS = [
  { id: '1_week', label: '1 Week', note: '7 days UTC · Instant activation' },
  { id: '1_month', label: '1 Month', note: '1 calendar month · Full updates' },
  { id: 'lifetime', label: 'Lifetime', note: 'Perpetual entitlement · No renewal' },
];

const Home = () => {
  const navigate = useNavigate();
  const [previewTier, setPreviewTier] = useState('1_month');

  const { data: productsData, isLoading: productsLoading } = useProducts(
    'page=1&limit=8&sort=createdAt_desc'
  );

  const { data: bundlesRes, isLoading: bundlesLoading } = useQuery({
    queryKey: ['homeBundles'],
    queryFn: async () => await api.get('/bundles?page=1&limit=3'),
  });

  const { data: statsRes } = useQuery({
    queryKey: ['publicStats'],
    queryFn: async () => await getPublicStats(),
  });

  const featuredProducts = (productsData?.data || []).slice(0, 8);
  const featuredBundles = (bundlesRes?.data || []).slice(0, 3);
  const categoryMap = statsRes?.data?.categories || {};

  const activeCategories = Object.entries(categoryMap)
    .filter(([slug, count]) => slug !== 'bundles' && Number(count) > 0)
    .map(([slug, count]) => ({
      ...getCategoryMeta(slug),
      count: Number(count),
    }));

  const selectedTierMeta =
    HERO_PREVIEW_TIERS.find((t) => t.id === previewTier) || HERO_PREVIEW_TIERS[1];

  return (
    <div className="bg-[#0F0F12] text-[#F4F4F5]">
      {/* Hero Section — Asymmetric Two-Column Workbench Layout */}
      <section className="border-b border-white/[0.08] bg-[#0A0A0C]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Copy & Primary Actions */}
            <div className="lg:col-span-7 space-y-6">
              <MaskedReveal>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[6px] bg-[#16161A] border border-white/[0.08] text-xs font-mono text-[#A1A1AA]">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span>Direct-to-consumer digital store</span>
                </div>
              </MaskedReveal>

              <MaskedReveal delay={0.05}>
                <h1 className="text-3xl sm:text-5xl font-semibold leading-[1.08] tracking-[-0.03em] text-[#F4F4F5] max-w-2xl">
                  Company-curated software, developer tooling, and digital assets
                </h1>
              </MaskedReveal>

              <ScrollReveal delay={0.1} y={14}>
                <p className="text-base sm:text-lg text-[#A1A1AA] max-w-xl leading-relaxed">
                  Purchase verified digital products directly from StreamKart with configurable access durations, encrypted license allocation, and private Cloudflare R2 file delivery.
                </p>
              </ScrollReveal>

              <div className="max-w-lg pt-1">
                <SearchBar
                  onSearch={(q) => navigate(`/search?q=${encodeURIComponent(q)}`)}
                  placeholder="Search software, developer tools, AI utilities"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/products">
                  <Button size="lg" variant="primary">
                    <span>Browse catalog</span>
                    <HiArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link to="/bundles">
                  <Button size="lg" variant="secondary">
                    Explore bundles
                  </Button>
                </Link>
              </div>
            </div>

            {/* Right Realistic Product & Fulfilment Inspector Moment */}
            <ParallaxContainer offset={22} className="lg:col-span-5">
              <div className="bg-[#16161A] border border-white/[0.1] rounded-[16px] p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                  <div>
                    <p className="text-xs font-mono text-[#71717A]">Fulfilment architecture</p>
                    <p className="text-sm font-semibold text-[#F4F4F5] mt-0.5">
                      Automated Entitlement Preview
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-[4px] bg-emerald-500/12 border border-emerald-500/25 text-emerald-400 text-[11px] font-mono">
                    Verified flow
                  </span>
                </div>

                {/* Interactive Tier Selector */}
                <div className="space-y-2">
                  <span className="text-xs text-[#A1A1AA] block">Access duration model</span>
                  <div className="grid grid-cols-3 gap-2">
                    {HERO_PREVIEW_TIERS.map((tier) => {
                      const active = previewTier === tier.id;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => setPreviewTier(tier.id)}
                          className={`py-2 px-3 rounded-[8px] border text-xs font-mono transition-colors text-left ${
                            active
                              ? 'bg-[#7C3AED]/15 border-[#8B5CF6] text-[#F4F4F5]'
                              : 'bg-[#1F1F26] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]'
                          }`}
                        >
                          {tier.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs font-mono text-[#71717A] pt-1">{selectedTierMeta.note}</p>
                </div>

                {/* Delivery Pipelines Table */}
                <div className="divide-y divide-white/[0.06] border border-white/[0.08] rounded-[10px] bg-[#0F0F12] text-xs">
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-[#F4F4F5]">
                      <HiDocumentDownload className="w-4 h-4 text-[#A78BFA]" />
                      Digital File
                    </span>
                    <span className="font-mono text-[#71717A]">120s R2 presigned URL</span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-[#F4F4F5]">
                      <HiKey className="w-4 h-4 text-[#A78BFA]" />
                      License Key
                    </span>
                    <span className="font-mono text-[#71717A]">AES-256-GCM encrypted</span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-[#F4F4F5]">
                      <HiLink className="w-4 h-4 text-[#A78BFA]" />
                      Hosted Link
                    </span>
                    <span className="font-mono text-[#71717A]">Owner-gated HTTPS access</span>
                  </div>
                </div>
              </div>
            </ParallaxContainer>
          </div>
        </div>
      </section>

      <KineticMarquee
        items={[
          'Direct-to-Consumer Storefront',
          '1 Week · 1 Month · Lifetime Access',
          'Razorpay HMAC-Verified Checkout',
          'Cloudflare R2 Private Delivery',
          'AES-256 Encrypted License Pool',
          'Custom Engineering Quotations',
        ]}
      />

      {/* Featured Digital Products */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-semibold text-[#F4F4F5]">Featured products</h2>
            <p className="text-sm text-[#A1A1AA] mt-1">
              Recently published tools, templates, and software licenses from the catalog.
            </p>
          </div>
          <Link
            to="/products"
            className="text-sm font-medium text-[#A78BFA] hover:text-[#C4B5FD] inline-flex items-center gap-1.5"
          >
            <span>View all products</span>
            <HiArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {productsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <CardSkeleton key={n} />
            ))}
          </div>
        ) : featuredProducts.length === 0 ? (
          <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-10 text-center">
            <p className="text-sm text-[#A1A1AA]">
              No active products have been published yet. Configure products in the Admin Console.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredProducts.map((product, idx) => (
              <ScrollReveal key={product._id} delay={Math.min(idx * 0.05, 0.25)}>
                <ProductCard product={product} />
              </ScrollReveal>
            ))}
          </div>
        )}
      </section>

      {/* Browse by Active Categories */}
      {activeCategories.length > 0 && (
        <section className="border-y border-white/[0.08] bg-[#0A0A0C]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="text-2xl font-semibold text-[#F4F4F5]">Browse by category</h2>
                <p className="text-sm text-[#A1A1AA] mt-1">
                  Showing active catalog categories populated by administrators.
                </p>
              </div>
              <Link
                to="/categories"
                className="text-sm font-medium text-[#A78BFA] hover:text-[#C4B5FD] inline-flex items-center gap-1.5"
              >
                <span>All categories</span>
                <HiArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeCategories.map((cat) => (
                <Link
                  key={cat.value}
                  to={`/categories/${cat.value}`}
                  className="bg-[#16161A] border border-white/[0.08] hover:border-[#8B5CF6]/50 rounded-[12px] p-4 flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F4F4F5] truncate">{cat.label}</p>
                    <p className="text-xs text-[#71717A] truncate mt-0.5">{cat.description}</p>
                  </div>
                  <span className="font-mono sk-tabular text-xs px-2.5 py-1 rounded-[6px] bg-[#1F1F26] border border-white/[0.08] text-[#A1A1AA] flex-shrink-0">
                    {cat.count}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Curated Bundles */}
      {(bundlesLoading || featuredBundles.length > 0) && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-semibold text-[#F4F4F5]">Curated bundles</h2>
              <p className="text-sm text-[#A1A1AA] mt-1">
                Multi-product toolkits packaged with unified duration access.
              </p>
            </div>
            <Link
              to="/bundles"
              className="text-sm font-medium text-[#A78BFA] hover:text-[#C4B5FD] inline-flex items-center gap-1.5"
            >
              <span>View all bundles</span>
              <HiArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {bundlesLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <CardSkeleton key={n} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {featuredBundles.map((bundle, idx) => (
                <ScrollReveal key={bundle._id} delay={idx * 0.06}>
                  <BundleCard bundle={bundle} />
                </ScrollReveal>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Platform Standards & Why StreamKart */}
      <section className="border-t border-white/[0.08] bg-[#0A0A0C]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <h2 className="text-2xl font-semibold text-[#F4F4F5]">
                Built for direct digital commerce
              </h2>
              <p className="text-sm text-[#A1A1AA] mt-2 leading-relaxed">
                Every product in the store is managed, priced, and fulfilled directly by StreamKart—eliminating unreliable third-party listings.
              </p>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/[0.08] border border-white/[0.08] rounded-[12px] bg-[#16161A]">
              <div className="p-5 flex items-start gap-3.5">
                <HiShieldCheck className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#F4F4F5]">
                    Verified Razorpay payment activation
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                    Access unlocks atomically only after HMAC-SHA256 server signature and webhook confirmation.
                  </p>
                </div>
              </div>
              <div className="p-5 flex items-start gap-3.5">
                <HiCheckCircle className="w-5 h-5 text-[#A78BFA] flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#F4F4F5]">
                    Clear duration & access rules
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                    Select 1 Week, 1 Calendar Month, or Lifetime passes where configured, tracked accurately in UTC inside My Library.
                  </p>
                </div>
              </div>
              <div className="p-5 flex items-start gap-3.5">
                <HiDocumentDownload className="w-5 h-5 text-[#A1A1AA] flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-[#F4F4F5]">
                    Private storage and encrypted keys
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">
                    Files stream via short-lived Cloudflare R2 signed URLs and license keys stay encrypted at rest until customer reveal.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Services Preview */}
      <section className="border-t border-white/[0.08] bg-[#0F0F12]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-block text-xs font-mono text-[#A78BFA]">
                Upcoming business vertical
              </span>
              <h2 className="text-xl font-semibold text-[#F4F4F5]">
                Custom engineering, AI integration, and UI/UX services
              </h2>
              <p className="text-sm text-[#A1A1AA]">
                Alongside off-the-shelf digital tools, StreamKart is preparing structured engineering engagements across {PLANNED_SERVICES.slice(0, 4).map((s) => s.title).join(', ')}, and custom software builds.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 flex-shrink-0">
              <Link to="/services">
                <Button variant="secondary" size="md">
                  Explore planned services
                </Button>
              </Link>
              <Link to="/contact">
                <Button variant="primary" size="md">
                  Contact team
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
