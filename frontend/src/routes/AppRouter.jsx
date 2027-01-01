import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import MainLayout from '../components/layouts/MainLayout';
import AuthLayout from '../components/layouts/AuthLayout';
import DashboardLayout from '../components/layouts/DashboardLayout';
import ProtectedRoute from './ProtectedRoute';
import RoleRoute from './RoleRoute';
import PageLoader from '../components/ui/PageLoader';
import ErrorBoundary from '../components/common/ErrorBoundary';

const safeLazy = (importFn) => {
  return lazy(async () => {
    try {
      return await importFn();
    } catch (error) {
      console.error('Failed to load route module:', error);
      const isChunkError =
        error?.name === 'TypeError' ||
        error?.message?.includes('Failed to fetch dynamically imported module') ||
        error?.message?.includes('Importing a module script failed');

      if (isChunkError) {
        const reloadKey = 'streamkart_chunk_reload_count';
        const reloadCount = parseInt(sessionStorage.getItem(reloadKey) || '0', 10);
        if (reloadCount < 2) {
          sessionStorage.setItem(reloadKey, (reloadCount + 1).toString());
          window.location.reload();
          return new Promise(() => {});
        }
      }
      throw error;
    }
  });
};

// Auth Pages
const Login = safeLazy(() => import('../pages/auth/Login'));
const Register = safeLazy(() => import('../pages/auth/Register'));
const PhoneLogin = safeLazy(() => import('../pages/auth/PhoneLogin'));
const ForgotPassword = safeLazy(() => import('../pages/auth/ForgotPassword'));
const VerifyEmail = safeLazy(() => import('../pages/auth/VerifyEmail'));

// Public / Storefront Pages
const Home = safeLazy(() => import('../pages/marketplace/Home'));
const ProductList = safeLazy(() => import('../pages/marketplace/ProductList'));
const ProductDetail = safeLazy(() => import('../pages/marketplace/ProductDetail'));
const Categories = safeLazy(() => import('../pages/marketplace/Categories'));
const Bundles = safeLazy(() => import('../pages/marketplace/Bundles'));
const BundleDetail = safeLazy(() => import('../pages/marketplace/BundleDetail'));
const Services = safeLazy(() => import('../pages/marketplace/Services'));
const ServiceDetail = safeLazy(() => import('../pages/marketplace/ServiceDetail'));
const Search = safeLazy(() => import('../pages/marketplace/Search'));
const Checkout = safeLazy(() => import('../pages/marketplace/Checkout'));
const PaymentCancel = safeLazy(() => import('../pages/marketplace/PaymentCancel'));
const PaymentSuccess = safeLazy(() => import('../pages/marketplace/PaymentSuccess'));
const PaymentVerificationPending = safeLazy(() => import('../pages/marketplace/PaymentVerificationPending'));
const Cart = safeLazy(() => import('../pages/marketplace/Cart'));
const Wishlist = safeLazy(() => import('../pages/marketplace/Wishlist'));
const About = safeLazy(() => import('../pages/public/About'));
const Contact = safeLazy(() => import('../pages/public/Contact'));
const Privacy = safeLazy(() => import('../pages/public/Privacy'));
const Terms = safeLazy(() => import('../pages/public/Terms'));
const RefundPolicy = safeLazy(() => import('../pages/public/RefundPolicy'));
const NotFound = safeLazy(() => import('../pages/public/NotFound'));
const Maintenance = safeLazy(() => import('../pages/public/Maintenance'));

// Customer Dashboard Pages
const Dashboard = safeLazy(() => import('../pages/dashboard/Dashboard'));
const BuyerWallet = safeLazy(() => import('../pages/dashboard/BuyerWallet'));
const Orders = safeLazy(() => import('../pages/dashboard/Orders'));
const Library = safeLazy(() => import('../pages/dashboard/Library'));
const OrderDetail = safeLazy(() => import('../pages/dashboard/OrderDetail'));
const Profile = safeLazy(() => import('../pages/dashboard/Profile'));
const ServiceEnquiries = safeLazy(() => import('../pages/dashboard/ServiceEnquiries'));
const ServiceEnquiryDetail = safeLazy(() => import('../pages/dashboard/ServiceEnquiryDetail'));
const Notifications = safeLazy(() => import('../pages/marketplace/Notifications'));

// D2C Admin Pages
const AdminDashboard = safeLazy(() => import('../pages/admin/AdminDashboard'));
const ManageProducts = safeLazy(() => import('../pages/admin/ManageProducts'));
const AdminCategories = safeLazy(() => import('../pages/admin/AdminCategories'));
const AdminBundles = safeLazy(() => import('../pages/admin/AdminBundles'));
const AdminInventory = safeLazy(() => import('../pages/admin/AdminInventory'));
const ManageOrders = safeLazy(() => import('../pages/admin/ManageOrders'));
const AdminEntitlements = safeLazy(() => import('../pages/admin/AdminEntitlements'));
const ManagePayments = safeLazy(() => import('../pages/admin/ManagePayments'));
const ManageUsers = safeLazy(() => import('../pages/admin/ManageUsers'));
const AdminCoupons = safeLazy(() => import('../pages/admin/AdminCoupons'));
const AdminServices = safeLazy(() => import('../pages/admin/AdminServices'));
const AdminSettings = safeLazy(() => import('../pages/admin/AdminSettings'));

const withSuspense = (Component) => (
  <Suspense fallback={<PageLoader />}>
    <Component />
  </Suspense>
);

const adminChildren = [
  { index: true, element: withSuspense(AdminDashboard) },
  { path: 'products', element: withSuspense(ManageProducts) },
  { path: 'categories', element: withSuspense(AdminCategories) },
  { path: 'bundles', element: withSuspense(AdminBundles) },
  { path: 'inventory', element: withSuspense(AdminInventory) },
  { path: 'orders', element: withSuspense(ManageOrders) },
  { path: 'entitlements', element: withSuspense(AdminEntitlements) },
  { path: 'payments', element: withSuspense(ManagePayments) },
  { path: 'customers', element: withSuspense(ManageUsers) },
  { path: 'users', element: <Navigate to="/admin/customers" replace /> },
  { path: 'buyer-refunds', element: <Navigate to="/admin/payments" replace /> },
  { path: 'coupons', element: withSuspense(AdminCoupons) },
  { path: 'services', element: withSuspense(AdminServices) },
  { path: 'settings', element: withSuspense(AdminSettings) },
];

const standardRouter = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <ErrorBoundary />,
    children: [
      { index: true, element: withSuspense(Home) },
      { path: 'products', element: withSuspense(ProductList) },
      { path: 'products/:id', element: withSuspense(ProductDetail) },
      { path: 'categories', element: withSuspense(Categories) },
      { path: 'categories/:slug', element: withSuspense(Categories) },
      { path: 'bundles', element: withSuspense(Bundles) },
      { path: 'bundles/:id', element: withSuspense(BundleDetail) },
      { path: 'services', element: withSuspense(Services) },
      { path: 'services/:slug', element: withSuspense(ServiceDetail) },
      { path: 'cart', element: withSuspense(Cart) },
      { path: 'wishlist', element: withSuspense(Wishlist) },
      { path: 'notifications', element: <ProtectedRoute>{withSuspense(Notifications)}</ProtectedRoute> },
      { path: 'payment-pending', element: <ProtectedRoute>{withSuspense(PaymentVerificationPending)}</ProtectedRoute> },
      { path: 'search', element: withSuspense(Search) },
      { path: 'checkout', element: withSuspense(Checkout) },
      { path: 'payment/success', element: <ProtectedRoute>{withSuspense(PaymentSuccess)}</ProtectedRoute> },
      { path: 'payment/cancel', element: withSuspense(PaymentCancel) },
      { path: 'about', element: withSuspense(About) },
      { path: 'contact', element: withSuspense(Contact) },
      { path: 'privacy', element: withSuspense(Privacy) },
      { path: 'terms', element: withSuspense(Terms) },
      { path: 'refund', element: withSuspense(RefundPolicy) },
    ],
  },
  {
    path: '/',
    element: <AuthLayout />,
    errorElement: <ErrorBoundary />,
    children: [
      { path: 'login', element: withSuspense(Login) },
      { path: 'register', element: withSuspense(Register) },
      { path: 'verify-email', element: withSuspense(VerifyEmail) },
      { path: 'phone-login', element: withSuspense(PhoneLogin) },
      { path: 'forgot-password', element: withSuspense(ForgotPassword) },
    ],
  },
  {
    path: '/dashboard',
    element: (
      <ProtectedRoute>
        <DashboardLayout />
      </ProtectedRoute>
    ),
    errorElement: <ErrorBoundary />,
    children: [
      { index: true, element: withSuspense(Dashboard) },
      { path: 'library', element: withSuspense(Library) },
      { path: 'orders', element: withSuspense(Orders) },
      { path: 'orders/:id', element: withSuspense(OrderDetail) },
      { path: 'services/enquiries', element: withSuspense(ServiceEnquiries) },
      { path: 'services/enquiries/:id', element: withSuspense(ServiceEnquiryDetail) },
      { path: 'profile', element: withSuspense(Profile) },
      { path: 'wallet', element: withSuspense(BuyerWallet) },
    ],
  },
  {
    path: '/admin',
    element: (
      <RoleRoute roles={['admin']}>
        <DashboardLayout />
      </RoleRoute>
    ),
    errorElement: <ErrorBoundary />,
    children: adminChildren,
  },
  { path: '*', element: withSuspense(NotFound), errorElement: <ErrorBoundary /> },
]);

const maintenanceRouter = createBrowserRouter([
  {
    path: '/admin',
    element: (
      <RoleRoute roles={['admin']}>
        <DashboardLayout />
      </RoleRoute>
    ),
    errorElement: <ErrorBoundary />,
    children: adminChildren,
  },
  {
    path: '*',
    element: withSuspense(Maintenance),
    errorElement: <ErrorBoundary />,
  },
]);

const envVal = import.meta.env.MAINTENANCE_MODE ?? import.meta.env.VITE_MAINTENANCE_MODE;
const isMaintenanceActive = envVal === 'true';
const activeRouter = isMaintenanceActive ? maintenanceRouter : standardRouter;

const AppRouter = () => (
  <ErrorBoundary>
    <RouterProvider router={activeRouter} />
  </ErrorBoundary>
);

export default AppRouter;
