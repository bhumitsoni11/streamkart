import { useOutlet, Link, ScrollRestoration } from 'react-router-dom';
import { HiArrowLeft, HiShieldCheck } from 'react-icons/hi';

const AuthLayout = () => {
  const outlet = useOutlet();

  return (
    <div className="min-h-screen w-full bg-[#0F0F12] text-[#F4F4F5] flex flex-col justify-between">
      {/* Top Bar */}
      <header className="w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] px-3 py-1.5 rounded-[8px] bg-[#16161A] border border-white/[0.08] transition-colors"
        >
          <HiArrowLeft className="w-3.5 h-3.5" />
          <span>Back to store</span>
        </Link>

        <Link to="/" className="flex items-center gap-2">
          <span className="h-6 w-6 rounded-[6px] bg-[#7C3AED] flex items-center justify-center border border-white/15">
            <span className="h-2 w-2 rounded-[2px] bg-[#F4F4F5]" />
          </span>
          <span className="text-sm font-semibold font-['Plus_Jakarta_Sans']">StreamKart</span>
        </Link>
      </header>

      {/* Main Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] bg-[#16161A] border border-white/[0.08] rounded-[16px] p-6 sm:p-8">
          {outlet}
        </div>
      </main>

      {/* Footer Note */}
      <footer className="py-5 px-4 text-center border-t border-white/[0.06] bg-[#0A0A0C]">
        <p className="inline-flex items-center gap-1.5 text-xs text-[#71717A]">
          <HiShieldCheck className="w-4 h-4 text-[#8B5CF6]" />
          Protected by Firebase Authentication and encrypted checkout
        </p>
      </footer>

      <ScrollRestoration />
    </div>
  );
};

export default AuthLayout;
