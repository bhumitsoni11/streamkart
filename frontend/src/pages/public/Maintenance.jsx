import { useEffect } from 'react';
import { HiOutlineCog } from 'react-icons/hi';

const Maintenance = () => {
  useEffect(() => {
    const originalTitle = document.title;
    document.title = 'StreamKart — Scheduled Maintenance';
    return () => {
      document.title = originalTitle;
    };
  }, []);

  return (
    <main className="min-h-screen w-full flex flex-col items-center justify-center bg-[#0A0A0C] text-[#F4F4F5] px-4 py-12">
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-8 sm:p-10 max-w-lg w-full text-center">
        <div className="h-12 w-12 rounded-lg bg-[#7C3AED]/15 border border-[#7C3AED]/30 text-[#A78BFA] flex items-center justify-center mx-auto mb-5">
          <HiOutlineCog className="w-6 h-6" />
        </div>
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-2">
          System Maintenance
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight mb-3">
          StreamKart is updating
        </h1>
        <p className="text-sm text-[#A1A1AA] leading-relaxed">
          We are deploying platform improvements. Existing orders and entitlements remain safe and will be accessible shortly.
        </p>
      </div>
    </main>
  );
};

export default Maintenance;
