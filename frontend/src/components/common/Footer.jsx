import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { HiArrowUp } from 'react-icons/hi';
import BrandLogo from './BrandLogo';
import ThemeToggle from './ThemeToggle';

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

      const count = Math.max(85, Math.min(200, Math.floor((width * height) / 5500)));
      stars = Array.from({ length: count }, (_, idx) => {
        // Deterministic-feeling spread with varied sizes and subtle twinkle
        const seed = (idx * 9301 + 49297) % 233280;
        const randA = seed / 233280;
        const randB = ((seed * 7 + 13) % 233280) / 233280;
        return {
          x: randA * width,
          y: randB * height,
          r: idx % 11 === 0 ? 1.8 : idx % 3 === 0 ? 1.2 : 0.75,
          alpha: 0.22 + (idx % 7) * 0.1,
          speed: 0.08 + (idx % 5) * 0.035,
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

const Footer = () => {
  const columns = [
    {
      links: [
        { label: 'Explore Products', to: '/products' },
        { label: 'Categories', to: '/categories' },
        { label: 'Curated Bundles', to: '/bundles' },
        { label: 'Services', to: '/services' },
        { label: 'About', to: '/about' },
      ],
    },
    {
      links: [
        { label: 'My Library', to: '/dashboard/library' },
        { label: 'My Orders', to: '/dashboard/orders' },
        { label: 'Service Enquiries', to: '/dashboard/services/enquiries' },
        { label: 'Contact', to: '/contact' },
      ],
    },
  ];

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="sk-vantaui-footer relative overflow-hidden pt-16 sm:pt-20 select-none">
      {/* Subtle speckled starfield canvas */}
      <StarfieldCanvas />

      <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8">
        {/* Top Section: Brand + Tagline + Theme Pill | Airy Link Columns */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-14">
          <div className="md:col-span-6 space-y-5">
            <Link to="/" className="inline-flex items-center">
              <BrandLogo />
            </Link>
            <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-xs">
              Direct-to-consumer digital tools, software licenses, bundles, and custom engineering services.
            </p>
            <div>
              <ThemeToggle className="!bg-white/[0.06] !border-white/[0.12]" />
            </div>
          </div>

          <div className="md:col-span-6 grid grid-cols-2 gap-8 sm:gap-12">
            {columns.map((col, idx) => (
              <ul key={idx} className="space-y-3">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      to={link.to}
                      className="text-sm text-[#D4D4D8] hover:text-white transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        {/* Legal & Copyright Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center pb-8 text-xs text-[#A1A1AA]">
          <div className="md:col-span-6">
            ©{new Date().getFullYear()} StreamKart. All rights reserved.
          </div>
          <div className="md:col-span-6 grid grid-cols-3 gap-4 sm:gap-8">
            <Link to="/privacy" className="text-[#D4D4D8] hover:text-white transition-colors">
              Privacy
            </Link>
            <Link to="/terms" className="text-[#D4D4D8] hover:text-white transition-colors">
              Terms
            </Link>
            <Link to="/refund" className="text-[#D4D4D8] hover:text-white transition-colors">
              Refund Policy
            </Link>
          </div>
        </div>

        {/* Signature Organic Tapered White Divider */}
        <div className="w-full py-2" aria-hidden="true">
          <svg
            viewBox="0 0 1200 18"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-3.5 opacity-95"
            preserveAspectRatio="none"
          >
            <path
              d="M2 10.5C95 7.2 240 6.1 420 7.4C610 8.8 790 6.3 990 7.8C1085 8.5 1155 9.8 1198 10.8C1150 12.1 1030 12.8 890 12.2C680 11.3 490 13.1 280 12.3C145 11.8 55 11.4 2 10.5Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>

        {/* Edge-to-Edge Lowercase Mega Wordmark + Floating Back-to-Top Control */}
        <div className="relative pt-4 pb-0 flex items-end justify-center overflow-hidden">
          <span
            aria-hidden="true"
            className="font-['Plus_Jakarta_Sans'] font-bold lowercase tracking-[-0.045em] text-white text-[17.5vw] sm:text-[15.8vw] xl:text-[210px] leading-[0.76] translate-y-[6%] whitespace-nowrap"
          >
            streamkart
          </span>

          <button
            type="button"
            onClick={scrollToTop}
            aria-label="Back to top"
            className="absolute right-0 bottom-5 sm:bottom-7 h-10 w-10 rounded-full bg-white/[0.1] hover:bg-white/[0.2] border border-white/[0.16] text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
          >
            <HiArrowUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
