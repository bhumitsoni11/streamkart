import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  HiArrowRight,
  HiCheckCircle,
  HiDocumentDownload,
  HiKey,
  HiLink,
  HiOutlineBriefcase,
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
  BlurFadeReveal,
  HorizontalScrollShowcase,
  KineticMarquee,
  MagneticButton,
  MaskedReveal,
  ParallaxContainer,
  RollingTextHover,
  ScrollReveal,
  SplitWordReveal,
} from '../../components/motion/KineticMotion';
import { EASE_EDITORIAL } from '../../components/motion/motionTokens';

const HERO_PREVIEW_TIERS = [
  { id: '1_week', label: '1 Week', note: '7 days UTC · Instant activation' },
  { id: '1_month', label: '1 Month', note: '1 calendar month · Full updates' },
  { id: 'lifetime', label: 'Lifetime', note: 'Perpetual entitlement · No renewal' },
];

const DELIVERY_SHOWCASE_MODES = [
  {
    id: 'files',
    label: 'R2 File Delivery',
    badge: 'Cloudflare R2 · Private Bucket',
    headline: 'Short-lived presigned downloads gated by order ownership.',
    detail:
      'Digital archives stay private in Cloudflare R2. On download click, StreamKart verifies your active entitlement and signs a 120-second URL directly to your browser.',
    specs: ['120s signed expiry', 'Magic-byte upload validation', 'Download counter enforced'],
    icon: HiDocumentDownload,
  },
  {
    id: 'licenses',
    label: 'Encrypted Keys',
    badge: 'AES-256-GCM · Atomic Allocation',
    headline: 'Zero duplicate keys with single-buyer reveal inside My Library.',
    detail:
      'Software serials and license pools remain AES-256-GCM encrypted in MongoDB. Keys allocate atomically on verified payment verification and never expose in public APIs.',
    specs: ['Atomic reservation', 'Buyer-only reveal', 'Auto-revoked on refund'],
    icon: HiKey,
  },
  {
    id: 'hosted',
    label: 'Hosted Access',
    badge: 'Owner-Gated HTTPS',
    headline: 'Controlled portal links bound to 1 Week, 1 Month, or Lifetime passes.',
    detail:
      'Private hosted workspaces and external tool portals unlock straight inside your entitlement dashboard while automatically respecting calendar-month or week UTC expirations.',
    specs: ['Server-checked UTC clock', 'No leaked public URLs', 'Instant bundle sync'],
    icon: HiLink,
  },
  {
    id: 'services',
    label: 'Custom Services',
    badge: 'Enquiry → Custom Quotation',
    headline: 'Direct engineering builds across Web, AI/ML, Automation & UI/UX.',
    detail:
      'Submit structured technical requirements and R2-secured specification files directly on any service page, then track admin review straight from your customer dashboard.',
    specs: ['Dynamic requirement intake', 'Private R2 brief uploads', 'Direct team review'],
    icon: HiOutlineBriefcase,
  },
];

const EDITORIAL_CAPABILITIES = [
  {
    index: '01',
    tag: 'D2C Ownership',
    title: 'Zero third-party middlemen',
    copy: 'Every license, bundle, and release is curated and supported directly by StreamKart.',
  },
  {
    index: '02',
    tag: 'HMAC-SHA256',
    title: 'Cryptographic payment lock',
    copy: 'Entitlements activate only after verified Razorpay server signatures and idempotent webhooks.',
  },
  {
    index: '03',
    tag: 'Calendar UTC',
    title: 'Transparent duration rules',
    copy: 'Exact 7-day, calendar-month, or perpetual access intervals persisted per order item.',
  },
  {
    index: '04',
    tag: 'Bundle Sync',
    title: 'Multi-product toolkits',
    copy: 'One unified checkout fans out individual entitlements across every included bundle product.',
  },
  {
    index: '05',
    tag: 'Service Desk',
    title: 'Technical build intake',
    copy: 'Scoped custom web apps, AI workflows, and design systems routed directly to our team.',
  },
];

const Home = () => {
  const navigate = useNavigate();
  const [previewTier, setPreviewTier] = useState('1_month');
  const [activeModeId, setActiveModeId] = useState('files');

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

  const activeMode =
    DELIVERY_SHOWCASE_MODES.find((m) => m.id === activeModeId) || DELIVERY_SHOWCASE_MODES[0];
  const ActiveModeIcon = activeMode.icon;

  return (
    <div className="bg-[#0F0F12] text-[#F4F4F5] overflow-x-clip">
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

              <SplitWordReveal
                as="h1"
                text="Company-curated software, developer tooling, and digital assets"
                className="text-3xl sm:text-5xl font-semibold leading-[1.08] tracking-[-0.03em] text-[#F4F4F5] max-w-2xl"
              />

              <BlurFadeReveal delay={0.12} y={14}>
                <p className="text-base sm:text-lg text-[#A1A1AA] max-w-xl leading-relaxed">
                  Purchase verified digital products directly from StreamKart with configurable access durations, encrypted license allocation, and private Cloudflare R2 file delivery.
                </p>
              </BlurFadeReveal>

              <ScrollReveal delay={0.16} y={12}>
                <div className="max-w-lg pt-1">
                  <SearchBar
                    onSearch={(q) => navigate(`/search?q=${encodeURIComponent(q)}`)}
                    placeholder="Search software, developer tools, AI utilities"
                  />
                </div>
              </ScrollReveal>

              <ScrollReveal delay={0.2} y={12}>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <MagneticButton>
                    <Link to="/products">
                      <Button size="lg" variant="primary" className="rounded-full px-6">
                        <RollingTextHover label="Browse catalog" />
                        <HiArrowRight className="w-4 h-4" />
                      </Button>
                    </Link>
                  </MagneticButton>
                  <MagneticButton strength={4}>
                    <Link to="/bundles">
                      <Button size="lg" variant="secondary" className="rounded-full px-6">
                        <RollingTextHover label="Explore bundles" />
                      </Button>
                    </Link>
                  </MagneticButton>
                </div>
              </ScrollReveal>
            </div>

            {/* Right Realistic Product & Fulfilment Inspector Moment */}
            <ParallaxContainer offset={22} className="lg:col-span-5">
              <div className="bg-[#16161A] border border-white/[0.1] rounded-[16px] p-5 sm:p-6 space-y-5 shadow-[0_20px_50px_rgba(0,0,0,0.3)]">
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

                {/* Interactive Tier Selector with Spring Indicator */}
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
                          className={`relative py-2 px-3 rounded-[8px] border text-xs font-mono transition-colors text-left cursor-pointer ${
                            active
                              ? 'border-[#00C853] text-[#F4F4F5]'
                              : 'bg-[#1F1F26] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="skHeroDurationTab"
                              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                              className="absolute inset-0 rounded-[7px] bg-[#00C853]/15"
                            />
                          )}
                          <span className="relative z-10">{tier.label}</span>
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
                      <HiDocumentDownload className="w-4 h-4 text-[#4ADE80]" />
                      Digital File
                    </span>
                    <span className="font-mono text-[#71717A]">120s R2 presigned URL</span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-[#F4F4F5]">
                      <HiKey className="w-4 h-4 text-[#4ADE80]" />
                      License Key
                    </span>
                    <span className="font-mono text-[#71717A]">AES-256-GCM encrypted</span>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-[#F4F4F5]">
                      <HiLink className="w-4 h-4 text-[#4ADE80]" />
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
          <BlurFadeReveal>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">Featured products</h2>
            <p className="text-sm text-[#A1A1AA] mt-1">
              Recently published tools, templates, and software licenses from the catalog.
            </p>
          </BlurFadeReveal>
          <Link
            to="/products"
            className="text-sm font-medium text-[#4ADE80] hover:text-[#86EFAC] inline-flex items-center gap-1.5"
          >
            <RollingTextHover label="View all products" />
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

      {/* VantaUI-Inspired Interactive Delivery Switcher & Dock */}
      <section className="border-y border-white/[0.08] bg-[#0A0A0C]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
          <BlurFadeReveal className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#4ADE80] mb-2">
                Fulfilment Inspection
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">
                Explore every delivery pipeline live
              </h2>
            </div>
            <p className="text-sm text-[#A1A1AA] max-w-md">
              Switch between StreamKart fulfilment engines below to inspect how files, license keys, hosted workspaces, and service briefs work end to end.
            </p>
          </BlurFadeReveal>

          <div className="bg-[#16161A] border border-white/[0.1] rounded-[18px] p-5 sm:p-8 space-y-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeMode.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: EASE_EDITORIAL }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
              >
                <div className="lg:col-span-7 space-y-4">
                  <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#00C853]/15 border border-[#00C853]/30 text-[11px] font-mono text-[#86EFAC]">
                    <ActiveModeIcon className="w-3.5 h-3.5" />
                    <span>{activeMode.badge}</span>
                  </span>
                  <h3 className="text-xl sm:text-2xl font-semibold text-[#F4F4F5] tracking-tight">
                    {activeMode.headline}
                  </h3>
                  <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-2xl">
                    {activeMode.detail}
                  </p>
                </div>

                <div className="lg:col-span-5 bg-[#0F0F12] border border-white/[0.08] rounded-xl p-5 space-y-3">
                  <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
                    Runtime Guarantees
                  </p>
                  {activeMode.specs.map((spec) => (
                    <div
                      key={spec}
                      className="flex items-center gap-2.5 text-xs font-medium text-[#F4F4F5]"
                    >
                      <HiCheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{spec}</span>
                    </div>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Floating Dock Switcher */}
            <div className="pt-2 flex justify-center">
              <div className="inline-flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-full bg-[#0F0F12] border border-white/[0.08]">
                {DELIVERY_SHOWCASE_MODES.map((mode) => {
                  const ModeIcon = mode.icon;
                  const active = mode.id === activeModeId;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setActiveModeId(mode.id)}
                      className={`relative px-4 py-2 rounded-full text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer ${
                        active ? 'text-[#F4F4F5]' : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="skDockActivePill"
                          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                          className="absolute inset-0 rounded-full bg-[#1F1F26] border border-white/[0.1]"
                        />
                      )}
                      <ModeIcon className="w-3.5 h-3.5 relative z-10 text-[#4ADE80]" />
                      <span className="relative z-10">{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Browse by Active Categories */}
      {activeCategories.length > 0 && (
        <section className="border-b border-white/[0.08] bg-[#0F0F12]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <BlurFadeReveal>
                <h2 className="text-2xl font-semibold text-[#F4F4F5]">Browse by category</h2>
                <p className="text-sm text-[#A1A1AA] mt-1">
                  Showing active catalog categories populated by administrators.
                </p>
              </BlurFadeReveal>
              <Link
                to="/categories"
                className="text-sm font-medium text-[#4ADE80] hover:text-[#86EFAC] inline-flex items-center gap-1.5"
              >
                <RollingTextHover label="All categories" />
                <HiArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeCategories.map((cat, idx) => (
                <ScrollReveal key={cat.value} delay={Math.min(idx * 0.04, 0.2)}>
                  <Link
                    to={`/categories/${cat.value}`}
                    className="group bg-[#16161A] border border-white/[0.08] hover:border-[#00C853]/50 hover:-translate-y-0.5 rounded-[12px] p-4 flex items-center justify-between gap-4 transition-[border-color,transform] duration-200"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4F4F5] group-hover:text-[#86EFAC] transition-colors truncate">
                        {cat.label}
                      </p>
                      <p className="text-xs text-[#71717A] truncate mt-0.5">{cat.description}</p>
                    </div>
                    <span className="font-mono sk-tabular text-xs px-2.5 py-1 rounded-[6px] bg-[#1F1F26] border border-white/[0.08] text-[#A1A1AA] flex-shrink-0">
                      {cat.count}
                    </span>
                  </Link>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Curated Bundles */}
      {(bundlesLoading || featuredBundles.length > 0) && (
        <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <BlurFadeReveal>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">Curated bundles</h2>
              <p className="text-sm text-[#A1A1AA] mt-1">
                Multi-product toolkits packaged with unified duration access.
              </p>
            </BlurFadeReveal>
            <Link
              to="/bundles"
              className="text-sm font-medium text-[#4ADE80] hover:text-[#86EFAC] inline-flex items-center gap-1.5"
            >
              <RollingTextHover label="View all bundles" />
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

      {/* LandoNorris-Inspired Scroll-Scrubbed Horizontal Capabilities Track */}
      <section className="border-t border-white/[0.08] bg-[#0A0A0C] py-16">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 mb-8">
          <BlurFadeReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#71717A] mb-2">
                Platform Architecture
              </p>
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#F4F4F5]">
                Built for direct digital commerce
              </h2>
            </div>
            <p className="text-xs font-mono text-[#71717A]">
              Every purchase verified server-side
            </p>
          </BlurFadeReveal>
        </div>

        <HorizontalScrollShowcase className="px-4 sm:px-6 lg:px-8">
          {EDITORIAL_CAPABILITIES.map((cap) => (
            <div
              key={cap.index}
              className="w-[290px] sm:w-[340px] shrink-0 bg-[#16161A] border border-white/[0.08] hover:border-[#00C853]/40 rounded-[14px] p-6 space-y-4 transition-colors"
            >
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#4ADE80]">{cap.index}</span>
                <span className="text-[#71717A]">{cap.tag}</span>
              </div>
              <h3 className="text-base font-semibold text-[#F4F4F5]">{cap.title}</h3>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">{cap.copy}</p>
            </div>
          ))}
        </HorizontalScrollShowcase>
      </section>

      {/* Upcoming Services Preview */}
      <section className="border-t border-white/[0.08] bg-[#0F0F12]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <ScrollReveal>
            <div className="bg-[#16161A] border border-white/[0.08] rounded-[12px] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <span className="inline-block text-xs font-mono text-[#4ADE80]">
                  Custom Engineering Vertical
                </span>
                <h2 className="text-xl font-semibold text-[#F4F4F5]">
                  Custom engineering, AI integration, and UI/UX services
                </h2>
                <p className="text-sm text-[#A1A1AA]">
                  Alongside off-the-shelf digital tools, StreamKart delivers scoped engagements across{' '}
                  {PLANNED_SERVICES.slice(0, 4).map((s) => s.title).join(', ')}, and custom software builds.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 flex-shrink-0">
                <MagneticButton strength={4}>
                  <Link to="/services">
                    <Button variant="secondary" size="md" className="rounded-full px-5">
                      <RollingTextHover label="Explore services" />
                    </Button>
                  </Link>
                </MagneticButton>
                <MagneticButton strength={4}>
                  <Link to="/contact">
                    <Button variant="primary" size="md" className="rounded-full px-5">
                      <RollingTextHover label="Contact team" />
                    </Button>
                  </Link>
                </MagneticButton>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
};

export default Home;
