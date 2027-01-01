import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  HiOutlineShieldCheck,
  HiOutlineKey,
  HiOutlineCollection,
  HiOutlineCode,
  HiArrowRight,
  HiOutlineCloudDownload,
} from 'react-icons/hi';
import { getPublicStats } from '../../services/public.service';
import Button from '../../components/ui/Button';
import { MaskedReveal, ScrollReveal } from '../../components/motion/KineticMotion';
import { D2C_CATEGORY_CATALOG } from '../../utils/catalog';

const About = () => {
  const { data: stats } = useQuery({
    queryKey: ['publicStats'],
    queryFn: async () => {
      const response = await getPublicStats();
      return response.data;
    },
    retry: 1,
    staleTime: 10 * 60 * 1000,
  });

  const activeProductCount = stats?.categories
    ? Object.entries(stats.categories)
        .filter(([key]) => key !== 'bundles')
        .reduce((sum, [, count]) => sum + Number(count || 0), 0)
    : null;

  useEffect(() => {
    document.title = 'About StreamKart — Direct-to-Consumer Digital Commerce';
  }, []);

  const pillars = [
    {
      icon: HiOutlineShieldCheck,
      title: 'Direct-to-Consumer Ownership',
      description:
        'Every product, bundle, license key, and digital asset in our catalog is published, verified, and fulfilled directly by StreamKart.',
    },
    {
      icon: HiOutlineKey,
      title: 'Flexible Duration Licensing',
      description:
        'Products support admin-configured 1 Week, 1 Month (calendar month), and Lifetime plans with clear delivery rules.',
    },
    {
      icon: HiOutlineCloudDownload,
      title: 'Encrypted Fulfilment',
      description:
        'Purchased files are served via time-limited Cloudflare R2 signed links, license keys remain encrypted at rest, and access activates only after Razorpay verification.',
    },
    {
      icon: HiOutlineCode,
      title: 'Engineering & Freelancing Ready',
      description:
        'Alongside curated developer & creative software, StreamKart is preparing scoped engineering, AI automation, and web build services.',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-16">
      {/* Header */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start border-b border-white/[0.08] pb-12">
        <div className="lg:col-span-8">
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-3">
            About StreamKart
          </p>
          <MaskedReveal>
            <h1 className="text-3xl sm:text-5xl font-bold text-[#F4F4F5] tracking-tight leading-[1.12] mb-5">
              Built for direct digital distribution and verifiable software delivery.
            </h1>
          </MaskedReveal>
          <p className="text-base text-[#A1A1AA] leading-relaxed max-w-2xl mb-8">
            StreamKart operates a direct-to-customer digital storefront. We curate, package, and deliver software applications, AI utilities, developer tools, creative packs, and multi-product bundles without third-party intermediary friction.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/products">
              <Button size="lg">
                Browse Catalog <HiArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/bundles">
              <Button variant="secondary" size="lg">
                Explore Bundles
              </Button>
            </Link>
          </div>
        </div>

        {/* Live Telemetry Block */}
        <div className="lg:col-span-4 bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A]">
            Live Store Snapshot
          </p>
          <div className="grid grid-cols-2 gap-4 pt-2">
            <div className="p-3.5 rounded-lg bg-[#0F0F12] border border-white/[0.06]">
              <span className="text-xs text-[#71717A] block mb-1">Active Products</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-[#F4F4F5]">
                {activeProductCount !== null ? activeProductCount : '—'}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-[#0F0F12] border border-white/[0.06]">
              <span className="text-xs text-[#71717A] block mb-1">Categories</span>
              <span className="text-2xl font-bold font-mono tabular-nums text-[#F4F4F5]">
                {D2C_CATEGORY_CATALOG.length}
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-white/[0.06] text-xs text-[#A1A1AA] space-y-1.5">
            <p className="flex items-center justify-between">
              <span>Checkout Currency</span>
              <span className="font-mono text-[#F4F4F5]">INR (Razorpay)</span>
            </p>
            <p className="flex items-center justify-between">
              <span>Delivery Modes</span>
              <span className="font-mono text-[#F4F4F5]">Files · Keys · Links</span>
            </p>
          </div>
        </div>
      </section>

      {/* Operating Principles */}
      <section>
        <div className="mb-8">
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-2">
            Architecture &amp; Standards
          </p>
          <h2 className="text-2xl font-bold text-[#F4F4F5] tracking-tight">How StreamKart Works</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {pillars.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <ScrollReveal key={pillar.title} delay={idx * 0.06}>
                <div className="h-full bg-[#16161A] border border-white/[0.08] hover:border-white/[0.16] rounded-xl p-6 flex items-start gap-4 transition-colors">
                  <div className="w-10 h-10 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#A78BFA] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#F4F4F5] mb-1.5">{pillar.title}</h3>
                    <p className="text-sm text-[#A1A1AA] leading-relaxed">{pillar.description}</p>
                  </div>
                </div>
              </ScrollReveal>
            );
          })}
        </div>
      </section>

      {/* CTA Strip */}
      <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/30 text-[#A78BFA] flex items-center justify-center shrink-0">
            <HiOutlineCollection className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-[#F4F4F5]">Need a custom software solution or support?</h3>
            <p className="text-sm text-[#A1A1AA] mt-1">
              Explore our upcoming custom engineering services or reach out to our support team.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link to="/services">
            <Button variant="secondary">View Services</Button>
          </Link>
          <Link to="/contact">
            <Button>Contact Support</Button>
          </Link>
        </div>
      </section>
    </div>
  );
};

export default About;
