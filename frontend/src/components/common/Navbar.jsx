import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  HiMenu,
  HiX,
  HiShoppingCart,
  HiBell,
  HiSearch,
  HiMenuAlt2,
  HiChevronDown,
  HiLogout,
  HiCollection,
  HiCog,
  HiViewGrid,
} from 'react-icons/hi';
import { useQueryClient } from '@tanstack/react-query';
import useAuthStore from '../../store/authStore';
import useUiStore from '../../store/uiStore';
import useCartStore from '../../store/cartStore';
import { apiGet } from '../../services/api';
import { signOut } from '../../firebase/auth';
import { useSocket } from '../../context/SocketContext';
import Avatar from '../ui/Avatar';
import Button from '../ui/Button';
import BrandLogo from './BrandLogo';
import ThemeToggle from './ThemeToggle';
import toast from 'react-hot-toast';

const Navbar = () => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const dropdownRef = useRef(null);
  const queryClient = useQueryClient();
  const { user, isAuthenticated, logout } = useAuthStore();
  const { socket } = useSocket();
  const { setSidebarOpen } = useUiStore();
  const itemCount = useCartStore((s) => s.items.length);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const isDashboardRoute = pathname.startsWith('/dashboard') || pathname.startsWith('/admin');

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };
    if (profileOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [profileOpen]);

  useEffect(() => {
    const id = setTimeout(() => {
      setMobileOpen(false);
      setProfileOpen(false);
    }, 0);
    return () => clearTimeout(id);
  }, [pathname]);

  useEffect(() => {
    if (!isAuthenticated) {
      return undefined;
    }

    const fetchCounts = async () => {
      try {
        const resNotif = await apiGet('/notifications/unread-count');
        setUnreadCount(resNotif.data?.count || 0);
      } catch {
        // Non-blocking notification count
      }
    };
    fetchCounts();

    const interval = setInterval(fetchCounts, 60000);
    if (socket) {
      socket.on('new_notification', fetchCounts);
      socket.on('notifications_read', fetchCounts);
    }

    return () => {
      clearInterval(interval);
      if (socket) {
        socket.off('new_notification', fetchCounts);
        socket.off('notifications_read', fetchCounts);
      }
    };
  }, [isAuthenticated, socket]);

  const handleLogout = async () => {
    try {
      await signOut();
      logout();
      queryClient.clear();
      setProfileOpen(false);
      toast.success('Signed out');
      navigate('/');
    } catch {
      toast.error('Failed to sign out');
    }
  };

  const navLinks = [
    { to: '/products', label: 'Products' },
    { to: '/categories', label: 'Categories' },
    { to: '/bundles', label: 'Bundles' },
    { to: '/services', label: 'Services' },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-[72px] bg-[#0A0A0C]/95 backdrop-blur-md border-b border-white/[0.08]">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        {/* Left: Mobile Sidebar Toggle + Brand */}
        <div className="flex items-center gap-3">
          {isDashboardRoute && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="lg:hidden p-2 rounded-[8px] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors"
            >
              <HiMenuAlt2 className="w-5 h-5" />
            </button>
          )}

          <Link to="/" className="flex items-center">
            <BrandLogo />
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1 ml-6">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-[8px] text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-[#F4F4F5] bg-[#1F1F26]'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#16161A]'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>

          <Link
            to="/search"
            aria-label="Search catalog"
            className="h-9 w-9 rounded-[8px] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors"
          >
            <HiSearch className="w-[18px] h-[18px]" />
          </Link>

          <Link
            to="/cart"
            aria-label="Shopping cart"
            className="relative h-9 px-2.5 rounded-[8px] flex items-center gap-1.5 text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors"
          >
            <HiShoppingCart className="w-[18px] h-[18px]" />
            {itemCount > 0 && (
              <span className="text-[11px] font-mono sk-tabular font-semibold px-1.5 py-0.5 rounded-[4px] bg-[#7C3AED] text-white">
                {itemCount}
              </span>
            )}
          </Link>

          {isAuthenticated && (
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="relative h-9 w-9 rounded-[8px] hidden sm:flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors"
            >
              <HiBell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#8B5CF6]" />
              )}
            </Link>
          )}

          {isAuthenticated ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((p) => !p)}
                aria-expanded={profileOpen}
                className="flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-[8px] border border-white/[0.08] bg-[#16161A] hover:bg-[#1F1F26] transition-colors"
              >
                <Avatar src={user?.avatar} name={user?.name || user?.email} size="xs" />
                <span className="hidden sm:inline text-xs font-medium text-[#F4F4F5] max-w-[110px] truncate">
                  {user?.name || 'Account'}
                </span>
                <HiChevronDown className="w-3.5 h-3.5 text-[#71717A]" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-[#16161A] border border-white/[0.12] rounded-[12px] shadow-[0_16px_40px_rgba(0,0,0,0.5)] py-1.5 z-50 animate-scaleIn">
                  <div className="px-3.5 py-2.5 border-b border-white/[0.08]">
                    <p className="text-xs font-semibold text-[#F4F4F5] truncate">
                      {user?.name || 'Account'}
                    </p>
                    <p className="text-[11px] text-[#71717A] truncate">{user?.email}</p>
                  </div>

                  <div className="py-1">
                    {user?.role === 'admin' && (
                      <Link
                        to="/admin"
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[#C4B5FD] hover:bg-[#1F1F26]"
                      >
                        <HiViewGrid className="w-4 h-4" />
                        <span>Admin Console</span>
                      </Link>
                    )}
                    <Link
                      to="/dashboard/library"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[#F4F4F5] hover:bg-[#1F1F26]"
                    >
                      <HiCollection className="w-4 h-4 text-[#A1A1AA]" />
                      <span>My Library</span>
                    </Link>
                    <Link
                      to="/dashboard"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26]"
                    >
                      <HiViewGrid className="w-4 h-4" />
                      <span>Dashboard</span>
                    </Link>
                    <Link
                      to="/dashboard/profile"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26]"
                    >
                      <HiCog className="w-4 h-4" />
                      <span>Account Settings</span>
                    </Link>
                  </div>

                  <div className="pt-1 border-t border-white/[0.08]">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-rose-400 hover:bg-[#1F1F26] text-left"
                    >
                      <HiLogout className="w-4 h-4" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-2">
              <Link
                to="/login"
                className="px-3 py-1.5 text-sm font-medium text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
              >
                Log in
              </Link>
              <Link to="/products">
                <Button size="sm" variant="primary">
                  Browse catalog
                </Button>
              </Link>
            </div>
          )}

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen((p) => !p)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden h-9 w-9 rounded-[8px] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26]"
          >
            {mobileOpen ? <HiX className="w-5 h-5" /> : <HiMenu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileOpen && (
        <div className="md:hidden bg-[#0A0A0C] border-b border-white/[0.08] px-4 py-4 space-y-2">
          {navLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `block px-3 py-2.5 rounded-[8px] text-sm font-medium ${
                  isActive
                    ? 'bg-[#1F1F26] text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#16161A]'
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
          <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between">
            <span className="text-xs font-medium text-[#71717A]">Appearance</span>
            <ThemeToggle showLabels />
          </div>
          {!isAuthenticated && (
            <div className="pt-2 border-t border-white/[0.08] flex gap-2">
              <Link to="/login" className="flex-1">
                <Button variant="secondary" className="w-full" size="sm">
                  Log in
                </Button>
              </Link>
              <Link to="/register" className="flex-1">
                <Button variant="primary" className="w-full" size="sm">
                  Create account
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

export default Navbar;
