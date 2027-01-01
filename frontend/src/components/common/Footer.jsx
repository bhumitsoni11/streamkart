import { Link } from 'react-router-dom';
import { HiShieldCheck, HiClock, HiSupport } from 'react-icons/hi';

const Footer = () => {
  const columns = [
    {
      title: 'Storefront',
      links: [
        { label: 'Explore Products', to: '/products' },
        { label: 'Categories', to: '/categories' },
        { label: 'Curated Bundles', to: '/bundles' },
        { label: 'Custom Services', to: '/services' },
      ],
    },
    {
      title: 'Account',
      links: [
        { label: 'My Library', to: '/dashboard/library' },
        { label: 'My Orders', to: '/dashboard/orders' },
        { label: 'Account Settings', to: '/dashboard/profile' },
        { label: 'Wishlist', to: '/wishlist' },
      ],
    },
    {
      title: 'Company',
      links: [
        { label: 'About StreamKart', to: '/about' },
        { label: 'Contact & Support', to: '/contact' },
      ],
    },
    {
      title: 'Legal',
      links: [
        { label: 'Privacy Policy', to: '/privacy' },
        { label: 'Terms of Service', to: '/terms' },
        { label: 'Refund Policy', to: '/refund' },
      ],
    },
  ];

  return (
    <footer className="bg-[#0A0A0C] border-t border-white/[0.08] mt-auto text-[#F4F4F5]">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-8 gap-y-10">
          <div className="col-span-2">
            <Link to="/" className="inline-flex items-center gap-2.5 mb-4">
              <span className="h-7 w-7 rounded-[6px] bg-[#7C3AED] flex items-center justify-center border border-white/15">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#F4F4F5]" />
              </span>
              <span className="text-[17px] font-semibold tracking-tight font-['Plus_Jakarta_Sans']">
                StreamKart
              </span>
            </Link>
            <p className="text-[#A1A1AA] text-sm leading-relaxed max-w-xs">
              Direct-to-consumer digital tools, software licenses, curated bundles, and upcoming custom engineering services.
            </p>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <h4 className="text-sm font-semibold text-[#F4F4F5] mb-4">{col.title}</h4>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      to={link.to}
                      className="text-sm text-[#71717A] hover:text-[#F4F4F5] transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-6 border-t border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-[#71717A]">
            © {new Date().getFullYear()} StreamKart. All rights reserved.
          </p>
          <div className="flex flex-wrap items-center gap-5 text-xs text-[#A1A1AA]">
            <span className="inline-flex items-center gap-1.5">
              <HiShieldCheck className="w-4 h-4 text-emerald-400" />
              Server-verified Razorpay checkout
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HiClock className="w-4 h-4 text-[#A78BFA]" />
              Instant entitlement activation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HiSupport className="w-4 h-4 text-[#A1A1AA]" />
              Direct customer support
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
