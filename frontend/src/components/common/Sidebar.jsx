import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  HiHome,
  HiShoppingBag,
  HiClipboardList,
  HiUser,
  HiCube,
  HiUsers,
  HiChartBar,
  HiCog,
  HiOutlineTicket,
  HiCollection,
  HiCurrencyRupee,
  HiKey,
  HiShieldCheck,
  HiTag,
  HiBriefcase,
  HiSupport,
  HiArrowLeft,
} from 'react-icons/hi';
import useAuthStore from '../../store/authStore';
import useUiStore from '../../store/uiStore';

const Sidebar = () => {
  const { user } = useAuthStore();
  const { sidebarOpen, setSidebarOpen } = useUiStore();
  const { pathname } = useLocation();

  const isAdminContext = pathname.startsWith('/admin');

  const customerLinks = [
    { to: '/dashboard', icon: HiHome, label: 'Overview', end: true },
    { to: '/dashboard/library', icon: HiCollection, label: 'My Library' },
    { to: '/dashboard/orders', icon: HiClipboardList, label: 'My Orders' },
    { to: '/dashboard/services/enquiries', icon: HiBriefcase, label: 'Service Enquiries' },
    { to: '/dashboard/profile', icon: HiUser, label: 'Account Settings' },
    { to: '/dashboard/wallet', icon: HiCurrencyRupee, label: 'Wallet Refunds' },
    { to: '/contact', icon: HiSupport, label: 'Support' },
  ];

  const adminLinks = [
    { to: '/admin', icon: HiChartBar, label: 'Dashboard', end: true },
    { to: '/admin/products', icon: HiCube, label: 'Products' },
    { to: '/admin/categories', icon: HiTag, label: 'Categories' },
    { to: '/admin/bundles', icon: HiShoppingBag, label: 'Bundles' },
    { to: '/admin/inventory', icon: HiKey, label: 'Digital Inventory' },
    { to: '/admin/orders', icon: HiClipboardList, label: 'Orders' },
    { to: '/admin/entitlements', icon: HiShieldCheck, label: 'Entitlements' },
    { to: '/admin/payments', icon: HiCurrencyRupee, label: 'Payments' },
    { to: '/admin/customers', icon: HiUsers, label: 'Customers' },
    { to: '/admin/coupons', icon: HiOutlineTicket, label: 'Coupons & Discounts' },
    { to: '/admin/services', icon: HiBriefcase, label: 'Services' },
    { to: '/admin/settings', icon: HiCog, label: 'Settings' },
  ];

  const renderSection = (title, links) => (
    <div>
      <div className="px-3 mb-2">
        <span className="text-xs font-medium text-[#71717A]">{title}</span>
      </div>
      <ul className="space-y-1">
        {links.map((link) => (
          <li key={link.to}>
            <NavLink
              to={link.to}
              end={link.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `relative flex items-center gap-2.5 h-9 px-3 rounded-[8px] text-[13.5px] font-medium transition-colors ${
                  isActive
                    ? 'bg-[#1F1F26] text-[#F4F4F5] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#16161A]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r bg-[#00C853]"
                      aria-hidden="true"
                    />
                  )}
                  <link.icon
                    className={`w-4 h-4 flex-shrink-0 ${
                      isActive ? 'text-[#4ADE80]' : 'text-[#71717A]'
                    }`}
                  />
                  <span className="truncate">{link.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <>
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 bg-black/65 z-30 lg:hidden cursor-default"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        aria-label={isAdminContext ? 'Admin navigation' : 'Customer dashboard navigation'}
        className={`fixed top-[72px] left-0 bottom-0 w-[256px] bg-[#0A0A0C] border-r border-white/[0.08] z-30 overflow-y-auto transition-transform duration-200 lg:translate-x-0 flex flex-col justify-between ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 space-y-6">
          {isAdminContext
            ? renderSection('Administration', adminLinks)
            : renderSection('Customer workspace', customerLinks)}

          {!isAdminContext && user?.role === 'admin' && (
            <div className="pt-4 border-t border-white/[0.08]">
              <Link
                to="/admin"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center justify-between h-9 px-3 rounded-[8px] text-xs font-medium bg-[#16161A] border border-white/[0.08] text-[#86EFAC] hover:bg-[#1F1F26] transition-colors"
              >
                <span>Switch to Admin Console</span>
                <span>→</span>
              </Link>
            </div>
          )}

          {isAdminContext && (
            <div className="pt-4 border-t border-white/[0.08]">
              <Link
                to="/dashboard/library"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center gap-2 h-9 px-3 rounded-[8px] text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#16161A] transition-colors"
              >
                <HiArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Storefront</span>
              </Link>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-white/[0.08]">
          <div className="px-3 py-2 rounded-[8px] bg-[#16161A] border border-white/[0.06]">
            <p className="text-xs font-medium text-[#F4F4F5] truncate">
              {user?.name || 'StreamKart User'}
            </p>
            <p className="text-[11px] font-mono text-[#71717A] truncate">
              {user?.role === 'admin' ? 'Administrator' : 'Customer'}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
