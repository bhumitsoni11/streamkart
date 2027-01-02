import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiArrowRight, HiArrowUp, HiOutlineMail } from 'react-icons/hi';
import BrandLogo from './BrandLogo';
import ThemeToggle from './ThemeToggle';
import Button from '../ui/Button';
import {
  BlurFadeReveal,
  MagneticButton,
  RollingTextHover,
} from '../motion/KineticMotion';

const StarfieldCanvas = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = null;
    let width = 0;
    let height = 0;
    let stars = [];

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      height = parent.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.max(90, Math.min(220, Math.floor((width * height) / 5000)));
      stars = Array.from({ length: count }, (_, idx) => {
        const seed = (idx * 9301 + 49297) % 233280;
        const randA = seed / 233280;
        const randB = ((seed * 7 + 13) % 233280) / 233280;
        return {
          x: randA * width,
          y: randB * height,
          r: idx % 11 === 0 ? 1.8 : idx % 3 === 0 ? 1.2 : 0.75,
          alpha: 0.22 + (idx % 7) * 0.1,
          speed: 0.07 + (idx % 5) * 0.03,
          phase: idx * 0.65,
        };
      });
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        const twinkle = prefersReduced
          ? s.alpha
          : Math.max(0.15, Math.min(0.95, s.alpha + Math.sin(t * 0.0012 + s.phase) * 0.22));
        ctx.fillStyle = `rgba(255, 255, 255, ${twinkle.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();

        if (!prefersReduced) {
          s.y -= s.speed;
          if (s.y < -4) {
            s.y = height + 4;
          }
        }
      }
      if (!prefersReduced) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    if (prefersReduced) {
      draw(0);
    } else {
      animId = window.requestAnimationFrame(draw);
    }

    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};

/**
 * Animated horizon wave separator canvas inspired by VantaUI's footer divider.
 */
const HorizonWaveCanvas = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = null;
    let width = 0;
    const height = 22;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (t) => {
      ctx.clearRect(0, 0, width, height);
      ctx.beginPath();
      const mid = height / 2;
      for (let x = 0; x <= width; x += 6) {
        const edgeFade = Math.sin((x / Math.max(width, 1)) * Math.PI);
        const wave = prefersReduced
          ? 0
          : Math.sin(x * 0.012 - t * 0.0022) * 3.2 * edgeFade +
            Math.cos(x * 0.028 + t * 0.0014) * 1.4 * edgeFade;
        const y = mid + wave;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (!prefersReduced) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    resize();
    if (prefersReduced) {
      draw(0);
    } else {
      animId = window.requestAnimationFrame(draw);
    }

    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div className="relative w-full py-2 border-b border-white/[0.1]" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-[22px] block pointer-events-none" />
    </div>
  );
};

const Footer = () => {
  const [showBackTop, setShowBackTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowBackTop(window.scrollY > 360);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const linkGroups = [
    {
      title: 'Digital Products',
      links: [
        { label: 'Explore Products', to: '/products' },
        { label: 'Categories', to: '/categories' },
        { label: 'Search Store', to: '/search' },
      ],
    },
    {
      title: 'Services',
      links: [
        { label: 'Engineering Services', to: '/services' },
        { label: 'Request Custom Quote', to: '/services' },
        { label: 'Service Enquiries', to: '/dashboard/services/enquiries' },
        { label: 'About StreamKart', to: '/about' },
      ],
    },
    {
      title: 'Customer Account',
      links: [
        { label: 'Overview', to: '/dashboard' },
        { label: 'My Library', to: '/dashboard/library' },
        { label: 'My Orders', to: '/dashboard/orders' },
        { label: 'Account Settings', to: '/dashboard/profile' },
        { label: 'Contact Support', to: '/contact' },
      ],
    },
  ];

  const socialLinks = [
    {
      label: 'GitHub',
      href: 'https://github.com',
      icon: (
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fillRule="evenodd"
            d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
            clipRule="evenodd"
          />
        </svg>
      ),
    },
    {
      label: 'X (Twitter)',
      href: 'https://x.com',
      icon: (
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
    {
      label: 'LinkedIn',
      href: 'https://linkedin.com',
      icon: (
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19 3a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h14m-.5 15.5v-5.3a3.26 3.26 0 00-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 011.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 001.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 00-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      ),
    },
  ];

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <footer className="sk-vantaui-footer md:sticky md:bottom-0 z-0 relative overflow-hidden pt-10 sm:pt-14 select-none">
        <StarfieldCanvas />

        <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8">
          {/* Prominent Final CTA Strip inside the Curtain Footer */}
          <BlurFadeReveal className="pb-8 mb-8 border-b border-white/[0.1] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-medium text-[#4ADE80]">
                Direct digital store &amp; custom builds
              </p>
              <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-white leading-tight">
                Ready to deploy verified software or scope a custom build?
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <MagneticButton>
                <Link to="/products">
                  <Button
                    size="lg"
                    variant="inverse"
                    className="rounded-full px-6 font-semibold !bg-white hover:!bg-[#F4F4F5] !text-[#050507]"
                  >
                    <RollingTextHover label="Explore Products" />
                    <HiArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
              </MagneticButton>
              <MagneticButton>
                <Link to="/services">
                  <Button
                    size="lg"
                    variant="secondary"
                    className="rounded-full px-6 !bg-white/[0.08] !text-white !border-white/[0.16] hover:!bg-white/[0.14]"
                  >
                    <RollingTextHover label="Request a Quote" />
                  </Button>
                </Link>
              </MagneticButton>
            </div>
          </BlurFadeReveal>

          {/* Brand & Theme Switcher + Structured Storefront Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-8">
            <div className="lg:col-span-4 space-y-5">
              <Link to="/" className="inline-flex items-center">
                <BrandLogo />
              </Link>
              <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-xs">
                Direct-to-consumer software applications, digital assets, encrypted license keys, and custom engineering services.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <ThemeToggle className="!bg-white/[0.06] !border-white/[0.12]" />
                <div className="flex items-center gap-1.5">
                  {socialLinks.map((social) => (
                    <a
                      key={social.label}
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={social.label}
                      className="h-8 w-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.1] text-[#D4D4D8] hover:text-white flex items-center justify-center transition-colors"
                    >
                      {social.icon}
                    </a>
                  ))}
                </div>
              </div>

              <a
                href="mailto:support@streamkart.in"
                className="inline-flex items-center gap-2 text-xs font-mono text-[#D4D4D8] hover:text-white transition-colors"
              >
                <HiOutlineMail className="w-4 h-4 text-[#4ADE80]" />
                <span>support@streamkart.in</span>
              </a>
            </div>

            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-8">
              {linkGroups.map((group) => (
                <div key={group.title} className="space-y-3.5">
                  <p className="text-xs font-medium text-[#A1A1AA]">
                    {group.title}
                  </p>
                  <ul className="space-y-2.5">
                    {group.links.map((link) => (
                      <li key={link.label}>
                        <Link
                          to={link.to}
                          className="text-sm text-[#D4D4D8] hover:text-white transition-colors inline-block"
                        >
                          <RollingTextHover label={link.label} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Copyright & Legal Links */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 text-xs text-[#A1A1AA]">
            <div>
              ©{new Date().getFullYear()} StreamKart. All rights reserved.
            </div>
            <div className="flex flex-wrap items-center gap-6">
              <Link to="/privacy" className="text-[#D4D4D8] hover:text-white transition-colors">
                Privacy Policy
              </Link>
              <Link to="/terms" className="text-[#D4D4D8] hover:text-white transition-colors">
                Terms of Service
              </Link>
              <Link to="/refund" className="text-[#D4D4D8] hover:text-white transition-colors">
                Refund Policy
              </Link>
            </div>
          </div>

          {/* Animated Horizon Waveform Divider */}
          <HorizonWaveCanvas />

          {/* Oversized Clipped Lowercase Wordmark with Chromatic Slice Glitch */}
          <div className="relative pt-2 pb-0 flex items-end justify-center overflow-hidden">
            <span
              aria-hidden="true"
              className="sk-glitch-wordmark cursor-pointer font-['Plus_Jakarta_Sans'] font-bold lowercase tracking-[-0.05em] text-white text-[15.5vw] sm:text-[14vw] xl:text-[176px] leading-[0.76] translate-y-[6%] whitespace-nowrap"
            >
              <span className="sk-glitch-base">streamkart</span>
              <span className="sk-glitch-layer sk-glitch-cap">streamkart</span>
              <span className="sk-glitch-layer sk-glitch-top">streamkart</span>
              <span className="sk-glitch-layer sk-glitch-bottom">streamkart</span>
            </span>
          </div>
        </div>
      </footer>

      {/* Scroll-Triggered Back-to-Top Floating Button */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label="Scroll to top"
        className={`fixed right-5 bottom-5 sm:right-7 sm:bottom-7 z-40 h-10 w-10 rounded-full bg-[#16161A]/90 hover:bg-[#00C853] border border-white/[0.16] text-white hover:text-[#050A06] flex items-center justify-center backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-[transform,opacity,background-color,color] duration-250 cursor-pointer ${
          showBackTop ? 'scale-100 opacity-100' : 'scale-0 opacity-0 pointer-events-none'
        }`}
      >
        <HiArrowUp className="w-4 h-4" />
      </button>
    </>
  );
};

export default Footer;
