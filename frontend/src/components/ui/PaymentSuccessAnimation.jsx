import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { HiCheck } from 'react-icons/hi';

const PaymentSuccessAnimation = ({ onComplete }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onComplete?.();
    }, 2200);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0A0A0C]/95 backdrop-blur-sm px-4"
    >
      <div className="bg-[#16161A] border border-white/[0.1] rounded-xl p-8 max-w-sm w-full text-center">
        <div className="h-14 w-14 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] flex items-center justify-center mx-auto mb-5">
          <HiCheck className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold text-[#F4F4F5] tracking-tight">Payment Verified</h2>
        <p className="text-sm text-[#A1A1AA] mt-2">
          Your digital access is active. Redirecting to your library &amp; orders...
        </p>
      </div>
    </motion.div>
  );
};

export default PaymentSuccessAnimation;
