import { useOutlet, Link, useLocation, ScrollRestoration } from 'react-router-dom';
import { motion } from 'framer-motion';
import { HiArrowLeft, HiShieldCheck } from 'react-icons/hi';
import BrandLogo from '../common/BrandLogo';
import ThemeToggle from '../common/ThemeToggle';
import { EASE_EDITORIAL } from '../motion/motionTokens';

const AuthLayout = () => {
  const outlet = useOutlet();
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen w-full bg-[#0F0F12] text-[#F4F4F5] flex flex-col justify-between">
      {/* Top Bar */}
      <header className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] px-3 py-1.5 rounded-[8px] bg-[#16161A] border border-white/[0.08] transition-colors"
        >
          <HiArrowLeft className="w-3.5 h-3.5" />
          <span>Back to store</span>
        </Link>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link to="/" className="flex items-center">
            <BrandLogo compact />
          </Link>
        </div>
      </header>

      {/* Main Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 14, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: EASE_EDITORIAL }}
          className="w-full max-w-[420px] bg-[#16161A] border border-white/[0.08] rounded-[16px] p-6 sm:p-8"
        >
          {outlet}
        </motion.div>
      </main>

      {/* Footer Note */}
      <footer className="py-5 px-4 text-center border-t border-white/[0.06] bg-[#0A0A0C]">
        <p className="inline-flex items-center gap-1.5 text-xs text-[#71717A]">
          <HiShieldCheck className="w-4 h-4 text-[#00C853]" />
          Protected by Firebase Authentication and encrypted checkout
        </p>
      </footer>

      <ScrollRestoration />
    </div>
  );
};

export default AuthLayout;
