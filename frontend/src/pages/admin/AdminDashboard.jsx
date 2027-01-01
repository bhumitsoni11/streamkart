import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  HiArrowRight,
  HiOutlineCube,
  HiOutlineKey,
  HiOutlineClipboardList,
  HiOutlineCurrencyRupee,
  HiOutlineExclamationCircle,
} from 'react-icons/hi';
import StatsCard from '../../components/common/StatsCard';
import RevenueChart from '../../components/ui/RevenueChart';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import DataTable from '../../components/ui/DataTable';
import { getDashboardStats } from '../../services/admin.service';

const AdminDashboard = () => {
  const { data: stats, isLoading, isError, refetch } = useQuery({
    queryKey: ['adminStats'],
    queryFn: async () => {
      const response = await getDashboardStats();
      return response.data || {};
    },
  });

  const recentOrders = stats?.recentOrders || [];
  const pendingReviewOrders = recentOrders.filter(
    (o) => o.orderStatus === 'placed' || o.paymentStatus === 'pending'
  ).length;

  const quickActions = [
    {
      title: 'D2C Products',
      desc: 'Configure durations, delivery modes, and pricing',
      to: '/admin/products',
      icon: HiOutlineCube,
      tag: 'Catalog',
    },
    {
      title: 'Digital Inventory',
      desc: 'Upload Cloudflare R2 files, license keys, and hosted links',
      to: '/admin/inventory',
      icon: HiOutlineKey,
      tag: 'Assets',
    },
    {
      title: 'Entitlements & Retry',
      desc: 'Inspect customer order access and retry pending keys',
      to: '/admin/entitlements',
      icon: HiOutlineClipboardList,
      tag: 'Fulfilment',
    },
    {
      title: 'Payments & Refunds',
      desc: 'Inspect Razorpay orders and legacy wallet refunds',
      to: '/admin/payments',
      icon: HiOutlineCurrencyRupee,
      tag: 'Finance',
    },
  ];

  const orderColumns = [
    {
      key: 'id',
      label: 'Order Ref',
      render: (row) => (
        <div>
          <span className="font-mono text-xs font-semibold text-[#F4F4F5]">
            #{String(row._id).slice(-8).toUpperCase()}
          </span>
          <p className="text-xs text-[#71717A] truncate max-w-[180px]">
            {row.product?.title || row.items?.[0]?.title || 'Multi-item / Bundle'}
          </p>
        </div>
      ),
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-sm text-[#F4F4F5] truncate">{row.user?.name || 'Customer'}</p>
          <p className="text-xs text-[#71717A] truncate">{row.user?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'paymentStatus',
      label: 'Payment',
      render: (row) => (
        <Badge
          variant={
            row.paymentStatus === 'refunded'
              ? 'danger'
              : ['paid', 'payment_verified', 'not_required'].includes(row.paymentStatus)
              ? 'success'
              : 'warning'
          }
        >
          {row.paymentStatus || 'pending'}
        </Badge>
      ),
    },
    {
      key: 'createdAt',
      label: 'Date',
      render: (row) => (
        <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">
          {dayjs(row.createdAt).format('MMM DD, YYYY')}
        </span>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      align: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-[#F4F4F5] tabular-nums">
          ₹{Number(row.amount || row.totalAmount || 0).toLocaleString('en-IN')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-1">
            StreamKart Operations
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Admin Overview
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Live direct-to-consumer store metrics, order flow, and fulfilment shortcuts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/admin/products">
            <Button size="sm">Manage Products</Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => refetch()}>
            Refresh
          </Button>
        </div>
      </div>

      {isError && (
        <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 text-xs text-[#FCA5A5] flex items-center gap-2.5">
          <HiOutlineExclamationCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
          Unable to fetch live dashboard statistics from `/api/admin/stats`.
        </div>
      )}

      {/* KPI Metrics (strictly backend-supported fields) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          label="Total Customers"
          value={isLoading ? '—' : Number(stats?.totalUsers || 0).toLocaleString()}
          meta="Registered Firebase accounts"
        />
        <StatsCard
          label="Catalog Products"
          value={isLoading ? '—' : Number(stats?.totalProducts || 0).toLocaleString()}
          meta="Total product records"
        />
        <StatsCard
          label="Total Orders"
          value={isLoading ? '—' : Number(stats?.totalOrders || 0).toLocaleString()}
          meta={`${pendingReviewOrders} recent unpaid / placed`}
        />
        <StatsCard
          label="Verified Revenue"
          value={isLoading ? '—' : `₹${Number(stats?.totalRevenue || 0).toLocaleString('en-IN')}`}
          meta="Paid & payment_verified orders"
        />
      </div>

      {/* Quick Shortcuts */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">Operational Workflows</h2>
          <span className="text-xs text-[#71717A]">Direct D2C Controls</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.to}
                to={action.to}
                className="group bg-[#16161A] border border-white/[0.08] hover:border-[#7C3AED]/45 rounded-xl p-5 flex flex-col justify-between transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="w-9 h-9 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#A78BFA] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <Badge variant="neutral" size="sm">{action.tag}</Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-[#F4F4F5] group-hover:text-[#A78BFA] transition-colors">
                    {action.title}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed">{action.desc}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs font-medium text-[#A78BFA]">
                  <span>Open</span>
                  <HiArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Revenue Chart */}
      <RevenueChart data={stats?.monthlyRevenue} />

      {/* Recent Orders */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">Recent Orders</h2>
          <Link to="/admin/orders" className="text-xs font-medium text-[#A78BFA] hover:underline">
            View all orders
          </Link>
        </div>

        <DataTable
          columns={orderColumns}
          data={recentOrders.slice(0, 8)}
          isLoading={isLoading}
          emptyTitle="No orders recorded yet"
          emptyDescription="Orders appear here as customers complete Razorpay checkouts."
        />
      </section>
    </div>
  );
};

export default AdminDashboard;
