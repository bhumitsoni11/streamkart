import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  HiOutlineShoppingBag,
  HiOutlineCurrencyRupee,
  HiOutlineCollection,
  HiArrowRight,
  HiOutlineMail,
} from 'react-icons/hi';
import dayjs from 'dayjs';
import useAuthStore from '../../store/authStore';
import { getMyOrders } from '../../services/order.service';
import { getMyEntitlements } from '../../services/entitlement.service';
import StatsCard from '../../components/common/StatsCard';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import { MaskedReveal } from '../../components/motion/KineticMotion';

const Dashboard = () => {
  const { user } = useAuthStore();

  const { data: rawOrders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ['myOrders'],
    queryFn: async () => {
      const response = await getMyOrders();
      return response.data || [];
    },
  });

  const { data: entitlementRes, isLoading: libLoading } = useQuery({
    queryKey: ['myEntitlements', 'active'],
    queryFn: async () => await getMyEntitlements({ status: 'active', limit: 20 }),
  });

  const orders = rawOrders.filter((o) =>
    ['paid', 'payment_verified', 'not_required', 'refunded'].includes(o.paymentStatus)
  );
  const activeEntitlements = entitlementRes?.data || [];
  const totalOrders = orders.length;
  const totalSpent = orders.reduce(
    (sum, order) => sum + Number(order.amount || order.totalAmount || 0),
    0
  );

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
            Customer Account
          </p>
          <MaskedReveal>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
              Overview
            </h1>
          </MaskedReveal>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Welcome back, <span className="text-[#F4F4F5] font-medium">{user?.name || 'Customer'}</span>.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link to="/dashboard/library">
            <Button size="sm">
              Open Digital Library <HiArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatsCard
          icon={HiOutlineCollection}
          label="Active Entitlements"
          value={libLoading ? '...' : activeEntitlements.length}
          color="purple"
        />
        <StatsCard
          icon={HiOutlineShoppingBag}
          label="Verified Orders"
          value={ordersLoading ? '...' : totalOrders}
          color="blue"
        />
        <StatsCard
          icon={HiOutlineCurrencyRupee}
          label="Total Spend"
          value={ordersLoading ? '...' : `₹${totalSpent.toLocaleString()}`}
          color="green"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recent Orders Table */}
        <div className="lg:col-span-8 bg-[#16161A] border border-white/[0.08] rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
            <h2 className="text-sm font-semibold text-[#F4F4F5]">Recent Orders</h2>
            <Link
              to="/dashboard/orders"
              className="text-xs font-medium text-[#4ADE80] hover:text-[#86EFAC] transition-colors"
            >
              View all orders
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] text-[11px] font-mono uppercase tracking-[0.08em] text-[#71717A] bg-[#0F0F12]/60">
                  <th className="py-3 px-5">Order</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {ordersLoading ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-sm text-[#71717A]">
                      Loading order history...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-sm text-[#A1A1AA]">
                      No verified orders yet.{' '}
                      <Link to="/products" className="text-[#4ADE80] hover:underline">
                        Explore products
                      </Link>
                    </td>
                  </tr>
                ) : (
                  orders.slice(0, 6).map((o) => (
                    <tr key={o._id} className="hover:bg-[#1F1F26]/50 transition-colors">
                      <td className="py-3.5 px-5">
                        <Link
                          to={`/dashboard/orders/${o._id}`}
                          className="text-sm font-medium text-[#F4F4F5] hover:text-[#4ADE80] transition-colors block truncate max-w-[220px]"
                        >
                          {o.product?.title || o.items?.[0]?.title || 'Digital Order'}
                        </Link>
                        <span className="text-[11px] font-mono text-[#71717A]">
                          #{o._id.slice(-8).toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            o.paymentStatus === 'refunded'
                              ? 'danger'
                              : ['paid', 'payment_verified', 'not_required'].includes(o.paymentStatus)
                              ? 'success'
                              : 'warning'
                          }
                        >
                          {o.paymentStatus}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#A1A1AA] font-mono tabular-nums">
                        {dayjs(o.createdAt).format('MMM DD, YYYY')}
                      </td>
                      <td className="py-3.5 px-5 text-right text-sm font-mono font-semibold text-[#F4F4F5] tabular-nums">
                        ₹{Number(o.amount || o.totalAmount || 0).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Support Card */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <div className="w-10 h-10 rounded-lg bg-[#0F0F12] border border-white/[0.08] text-[#4ADE80] flex items-center justify-center">
              <HiOutlineMail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-[#F4F4F5]">Order &amp; License Support</h3>
              <p className="text-xs text-[#A1A1AA] mt-1.5 leading-relaxed">
                Need assistance with a license key, download limit, or Razorpay refund request? Contact support with your order reference.
              </p>
            </div>
            <Link to="/contact" className="block">
              <Button variant="secondary" className="w-full">
                Open Support Ticket
              </Button>
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Dashboard;
