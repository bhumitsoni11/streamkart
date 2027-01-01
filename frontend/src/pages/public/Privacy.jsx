import { useEffect } from 'react';
import { Link } from 'react-router-dom';

const sections = [
  {
    title: '1. Scope & Controller',
    body: 'StreamKart operates as a direct-to-consumer digital products platform. We collect only the account, transaction, and delivery telemetry required to authenticate your account, verify payments, and deliver digital goods securely.',
  },
  {
    title: '2. Account & Authentication Data',
    body: 'Authentication is handled via Firebase Authentication. We store your Firebase UID, verified email address, optional phone number, display name, and avatar URL to bind order entitlements strictly to your account.',
  },
  {
    title: '3. Payment Information',
    body: 'Payments are processed via Razorpay. StreamKart does not store card numbers, CVVs, UPI PINs, or netbanking credentials. We retain Razorpay order IDs, payment IDs, webhook event references, and verified amounts for order fulfilment and accounting.',
  },
  {
    title: '4. Digital Delivery & Access Logs',
    body: 'When you download digital assets via Cloudflare R2 signed URLs, reveal an assigned license key, or access a hosted link, StreamKart records entitlement usage counters and timestamps to enforce download rules and prevent unauthorized sharing.',
  },
  {
    title: '5. Data Protection & Retention',
    body: 'License keys and private asset storage keys are protected at rest and never returned on public unauthenticated endpoints. Order and transaction history are retained as required for tax compliance, dispute resolution, and legitimate customer library access.',
  },
  {
    title: '6. Contact & Data Requests',
    body: 'For privacy inquiries, data export questions, or account support, contact us through the StreamKart Support page.',
  },
];

const Privacy = () => {
  useEffect(() => {
    document.title = 'Privacy Policy — StreamKart';
  }, []);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="pb-6 mb-8 border-b border-white/[0.08]">
        <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-2">Legal</p>
        <h1 className="text-3xl font-bold text-[#F4F4F5] tracking-tight mb-2">Privacy Policy</h1>
        <p className="text-xs font-mono text-[#71717A]">Applies to StreamKart Direct-to-Consumer Storefront &amp; Customer Library</p>
      </div>

      <div className="space-y-4">
        {sections.map((section) => (
          <section key={section.title} className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6">
            <h2 className="text-base font-semibold text-[#F4F4F5] mb-2">{section.title}</h2>
            <p className="text-sm text-[#A1A1AA] leading-relaxed">{section.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-8 flex items-center justify-between text-xs text-[#A1A1AA] pt-6 border-t border-white/[0.08]">
        <Link to="/terms" className="hover:text-[#F4F4F5] transition-colors">Terms of Service</Link>
        <Link to="/contact" className="text-[#A78BFA] hover:text-[#C4B5FD] transition-colors">Contact Support</Link>
      </div>
    </div>
  );
};

export default Privacy;
