import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import toast from 'react-hot-toast';
import {
  HiOutlineInformationCircle,
  HiOutlineRefresh,
  HiOutlineShieldCheck,
  HiSearch,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import DataTable from '../../components/ui/DataTable';
import {
  getAllOrders,
  getOrderPaymentInspection,
  retryOrderEntitlements,
} from '../../services/admin.service';

dayjs.extend(utc);

const AdminEntitlements = () => {
  const [orderIdInput, setOrderIdInput] = useState('');
  const [activeOrderId, setActiveOrderId] = useState('');

  const { data: ordersRes, isLoading: ordersLoading } = useQuery({
    queryKey: ['adminOrders'],
    queryFn: async () => await getAllOrders(1, 50),
  });

  const orders = ordersRes?.data || [];

  const {
    data: inspectionRes,
    isLoading: inspectLoading,
    refetch: refetchInspection,
  } = useQuery({
    queryKey: ['adminEntitlementLookup', activeOrderId],
    queryFn: async () => await getOrderPaymentInspection(activeOrderId),
    enabled: Boolean(activeOrderId),
  });

  const retryMutation = useMutation({
    mutationFn: async (orderId) => await retryOrderEntitlements(orderId),
    onSuccess: (res) => {
      toast.success(res?.message || 'Pending entitlements retried.');
      refetchInspection();
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Retry failed');
    },
  });

  const handleLookup = (e) => {
    e.preventDefault();
    if (!orderIdInput.trim()) return;
    setActiveOrderId(orderIdInput.trim());
  };

  const entitlements = inspectionRes?.data?.entitlements || [];
  const inspectedOrder = inspectionRes?.data?.order;

  const entitlementColumns = [
    {
      key: 'product',
      label: 'Product',
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-[#F4F4F5]">
            {row.product?.title || 'Digital Product'}
          </p>
          <p className="text-xs font-mono text-[#71717A]">{row.product?._id || ''}</p>
        </div>
      ),
    },
    {
      key: 'option',
      label: 'Duration / Delivery',
      render: (row) => (
        <span className="text-xs font-mono text-[#A1A1AA]">
          {row.purchaseOption} · {row.deliveryType}
        </span>
      ),
    },
    {
      key: 'expiry',
      label: 'Access Window',
      render: (row) => (
        <span className="text-xs font-mono text-[#A1A1AA]">
          {row.expiresAt
            ? `${dayjs.utc(row.expiresAt).format('MMM DD, YYYY HH:mm')} UTC`
            : 'Lifetime (No expiry)'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge
          variant={
            row.status === 'active'
              ? 'success'
              : row.status === 'pending'
              ? 'info'
              : row.status === 'expired'
              ? 'warning'
              : 'danger'
          }
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'error',
      label: 'Notes',
      render: (row) => (
        <span className="text-xs text-[#A1A1AA]">
          {row.fulfilmentError || '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-1">
            Access Lifecycle
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Entitlements &amp; Recovery
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Inspect active, expired, pending, or revoked order entitlements and retry failed license fulfilment.
          </p>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex items-start gap-3 text-xs text-[#BFDBFE]">
        <HiOutlineInformationCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Global admin listing (`GET /api/admin/entitlements`) is not yet exposed by the backend. Select a recent order or paste any Order ID below to inspect its entitlements via `GET /api/payments/razorpay/orders/:orderId` and trigger `POST /api/entitlements/orders/:orderId/retry`.
        </p>
      </div>

      {/* Order Lookup Bar */}
      <form
        onSubmit={handleLookup}
        className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
      >
        <div className="relative flex-1">
          <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder="Paste MongoDB Order ID to inspect entitlements..."
            className="w-full pl-9 pr-3.5 py-2.5 bg-[#0F0F12] border border-white/[0.1] rounded-lg text-sm font-mono text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#7C3AED]"
          />
        </div>
        <Button type="submit" disabled={!orderIdInput.trim()}>
          Inspect Order Entitlements
        </Button>
      </form>

      {/* Quick Recent Orders Selector */}
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 space-y-3">
        <h2 className="text-xs font-mono uppercase tracking-[0.08em] text-[#71717A]">
          Recent Verified Orders
        </h2>
        {ordersLoading ? (
          <p className="text-xs text-[#71717A]">Loading orders...</p>
        ) : orders.length === 0 ? (
          <p className="text-xs text-[#71717A]">No orders available.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {orders.slice(0, 10).map((ord) => (
              <button
                key={ord._id}
                type="button"
                onClick={() => {
                  setOrderIdInput(ord._id);
                  setActiveOrderId(ord._id);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                  activeOrderId === ord._id
                    ? 'bg-[#7C3AED]/15 border-[#7C3AED]/50 text-[#C4B5FD]'
                    : 'bg-[#0F0F12] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                #{String(ord._id).slice(-8).toUpperCase()} ({ord.paymentStatus})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Inspected Result */}
      {activeOrderId && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#F4F4F5]">
                Entitlements for #{activeOrderId.slice(-8).toUpperCase()}
              </h2>
              {inspectedOrder && (
                <p className="text-xs font-mono text-[#71717A] mt-0.5">
                  Payment: {inspectedOrder.paymentStatus} · Order: {inspectedOrder.orderStatus}
                </p>
              )}
            </div>

            <Button
              size="sm"
              loading={retryMutation.isPending}
              onClick={() => retryMutation.mutate(activeOrderId)}
            >
              <HiOutlineRefresh className="w-4 h-4" /> Retry Pending Fulfilment
            </Button>
          </div>

          <DataTable
            columns={entitlementColumns}
            data={entitlements}
            isLoading={inspectLoading}
            emptyIcon={HiOutlineShieldCheck}
            emptyTitle="No entitlements on this order"
            emptyDescription="Entitlements activate automatically once Razorpay payment succeeds."
          />
        </div>
      )}
    </div>
  );
};

export default AdminEntitlements;
