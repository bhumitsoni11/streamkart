import { useEffect } from 'react';
import { Link } from 'react-router-dom';

const termsList = [
  {
    title: '1. Direct-to-Consumer Platform',
    body: 'Digital products and curated bundles sold on StreamKart are owned, priced, and fulfilled directly by StreamKart. All product prices are calculated authoritatively on our servers in INR.',
  },
  {
    title: '2. Purchase Durations & Entitlements',
    body: 'Products may offer 1 Week (7 days), 1 Month (one calendar month from activation), or Lifetime access as configured per product. Access activates strictly after server-side Razorpay payment signature verification.',
  },
  {
    title: '3. Delivery Types & Usage Rules',
    body: 'Depending on the product, fulfilment occurs via private downloadable files, assigned software license keys, or authorized hosted links. Redistribution, credential sharing, or automated scraping of protected assets is prohibited.',
  },
  {
    title: '4. Pricing, Coupons & Taxes',
    body: 'Promotional coupons are validated server-side against expiry dates, usage caps, and eligible products. StreamKart reserves the right to cancel unpaid or pricing-tampered orders before fulfilment.',
  },
  {
    title: '5. Refunds & Revocation',
    body: 'Approved refunds revoke the associated order entitlements and license keys automatically. See our Refund Policy for eligibility windows and rules.',
  },
  {
    title: '6. Upcoming Services',
    body: 'Custom freelancing and engineering services showcased on StreamKart are subject to separate written quotations and milestones.',
  },
];

const Terms = () => {
  useEffect(() => {
    document.title = 'Terms & Conditions — StreamKart';
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="pb-6 mb-8 border-b border-white/[0.08]">
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-2">Legal</p>
        <h1 className="text-3xl font-bold text-[#F4F4F5] tracking-tight mb-2">Terms &amp; Conditions</h1>
        <p className="text-xs font-mono text-[#71717A]">StreamKart Digital Products &amp; Licensing Terms</p>
      </div>

      <div className="space-y-4">
        {termsList.map((item) => (
          <section key={item.title} className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6">
            <h2 className="text-base font-semibold text-[#F4F4F5] mb-2">{item.title}</h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">{item.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-8 flex items-center justify-between text-xs text-[#A1A1AA] pt-6 border-t border-white/[0.08]">
        <Link to="/refund" className="hover:text-[#F4F4F5] transition-colors">Refund Policy</Link>
        <Link to="/privacy" className="hover:text-[#F4F4F5] transition-colors">Privacy Policy</Link>
      </div>
    </div>
  );
};

export default Terms;
