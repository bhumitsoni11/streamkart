import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { HiOutlineCheckCircle, HiOutlineExclamationCircle } from 'react-icons/hi';

const eligibleCases = [
  'The purchased digital product could not be delivered due to a technical failure or out-of-stock license allocation.',
  'Duplicate payment charges occurred for the same order reference.',
  'The wrong plan or duration was delivered relative to the verified order record.',
  'An approved cancellation occurred before asset download or license key reveal.',
];

const nonRefundableCases = [
  'Digital files have already been downloaded or license keys have already been revealed and confirmed working.',
  'The selected duration option (1 Week / 1 Month / Lifetime) was chosen accurately at checkout without defect.',
  'Access issues arise from customer policy violations or third-party vendor changes outside product scope.',
];

const RefundPolicy = () => {
  useEffect(() => {
    document.title = 'Refund Policy — StreamKart';
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div className="pb-6 border-b border-white/[0.08]">
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853] mb-2">Legal</p>
        <h1 className="text-3xl font-bold text-[#F4F4F5] tracking-tight mb-2">Refund Policy</h1>
        <p className="text-sm text-[#A1A1AA]">
          Refunds are issued directly through Razorpay to the original payment method. Approved refunds automatically revoke associated digital entitlements.
        </p>
      </div>

      <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#F4F4F5] mb-4">Eligible for Refund</h2>
        <div className="space-y-2.5">
          {eligibleCases.map((item) => (
            <div key={item} className="flex items-start gap-2.5 text-sm text-[#A1A1AA]">
              <HiOutlineCheckCircle className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#F4F4F5] mb-4">Non-Refundable Cases</h2>
        <div className="space-y-2.5">
          {nonRefundableCases.map((item) => (
            <div key={item} className="flex items-start gap-2.5 text-sm text-[#A1A1AA]">
              <HiOutlineExclamationCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#F4F4F5] mb-2">Legacy Wallet Balances</h2>
        <p className="text-sm text-[#A1A1AA] leading-relaxed">
          Customers with historical wallet balances from earlier versions of StreamKart can withdraw eligible funds directly through the{' '}
          <Link to="/dashboard/wallet" className="text-[#4ADE80] hover:text-[#86EFAC]">
            Refund Ledger
          </Link>{' '}
          in their dashboard.
        </p>
      </section>
    </div>
  );
};

export default RefundPolicy;
