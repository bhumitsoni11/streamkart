import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import toast from 'react-hot-toast';
import {
  HiSearch,
  HiOutlineEye,
  HiOutlineRefresh,
  HiOutlineShoppingBag,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Select from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import DataTable from '../../components/ui/DataTable';
import {
  getAllOrders,
  getOrderPaymentInspection,
  initiateRazorpayRefund,
  retryOrderEntitlements,
} from '../../services/admin.service';

dayjs.extend(utc);

const ManageOrders = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [refundReason, setRefundReason] = useState('Customer requested refund');

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ['adminOrders'],
    queryFn: async () => {
      const res = await getAllOrders(1, 100);
      return res.data || [];
    },
  });

  const { data: inspectionRes, isLoading: inspectLoading, refetch: refetchInspect } = useQuery({
    queryKey: ['adminOrderInspect', selectedOrderId],
    queryFn: async () => await getOrderPaymentInspection(selectedOrderId),
    enabled: Boolean(selectedOrderId),
  });

  const retryMutation = useMutation({
    mutationFn: async (orderId) => await retryOrderEntitlements(orderId),
    onSuccess: () => {
      toast.success('Entitlement fulfilment retry triggered.');
      refetchInspect();
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Retry failed');
    },
  });

  const refundMutation = useMutation({
    mutationFn: async (payload) => await initiateRazorpayRefund(payload),
    onSuccess: () => {
      toast.success('Razorpay refund processed and entitlements revoked.');
      refetchInspect();
      queryClient.invalidateQueries({ queryKey: ['adminOrders'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Refund failed');
    },
  });

  const filteredOrders = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return orders.filter((order) => {
      const matchesSearch =
        !q ||
        order._id?.toLowerCase().includes(q) ||
        order.user?.name?.toLowerCase().includes(q) ||
        order.user?.email?.toLowerCase().includes(q) ||
        order.product?.title?.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'all' ||
        order.orderStatus === statusFilter ||
        order.paymentStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, searchQuery, statusFilter]);

  const columns = [
    {
      key: 'id',
      label: 'Order Ref',
      render: (row) => (
        <div>
          <span className="font-mono text-xs font-semibold text-[#F4F4F5]">
            #{String(row._id).slice(-8).toUpperCase()}
          </span>
          <p className="text-xs text-[#71717A] font-mono">
            {dayjs(row.createdAt).format('MMM DD, YYYY HH:mm')}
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
      key: 'item',
      label: 'Items',
      render: (row) => (
        <span className="text-xs text-[#A1A1AA] line-clamp-1 max-w-[200px]">
          {row.product?.title || row.items?.[0]?.title || 'Order Items'}
        </span>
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
          {row.paymentStatus}
        </Badge>
      ),
    },
    {
      key: 'amount',
      label: 'Total',
      align: 'right',
      render: (row) => (
        <span className="font-mono font-semibold text-[#F4F4F5] tabular-nums">
          ₹{Number(row.amount || row.totalAmount || 0).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Inspect',
      align: 'right',
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setSelectedOrderId(row._id)}
        >
          <HiOutlineEye className="w-4 h-4" /> Inspect
        </Button>
      ),
    },
  ];

  const inspectedOrder = inspectionRes?.data?.order;
  const inspectedTxn = inspectionRes?.data?.transaction;
  const inspectedEntitlements = inspectionRes?.data?.entitlements || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#8B5CF6] mb-1">
            Order Ledger
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Orders
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Inspect payment status, transaction snapshots, and digital entitlement fulfilment.
          </p>
        </div>
        <span className="text-xs font-mono text-[#A1A1AA]">{orders.length} records</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Order ID, customer email, or product..."
            className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#7C3AED]"
          />
        </div>
        <div className="sm:col-span-4">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="payment_verified">Payment Verified</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending</option>
            <option value="refunded">Refunded</option>
          </Select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredOrders}
        isLoading={isLoading}
        emptyIcon={HiOutlineShoppingBag}
        emptyTitle="No orders found"
        emptyDescription="Customer orders will populate here."
      />

      {/* Order Detail Drawer / Modal */}
      <Modal
        isOpen={!!selectedOrderId}
        onClose={() => setSelectedOrderId(null)}
        title={selectedOrderId ? `Order #${selectedOrderId.slice(-8).toUpperCase()}` : 'Order'}
        subtitle="Full Razorpay payment inspection, entitlement status, and refund controls"
        size="xl"
      >
        {inspectLoading || !inspectedOrder ? (
          <p className="text-sm text-[#A1A1AA] py-8 text-center">Loading order inspection...</p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
                <span className="text-[#71717A] block mb-1">Amount</span>
                <span className="text-lg font-mono font-bold text-[#F4F4F5]">
                  ₹{Number(inspectedOrder.amount || 0).toLocaleString('en-IN')}{' '}
                  {inspectedOrder.currency || 'INR'}
                </span>
              </div>
              <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
                <span className="text-[#71717A] block mb-1">Payment Status</span>
                <Badge variant={inspectedOrder.paymentStatus === 'refunded' ? 'danger' : 'success'}>
                  {inspectedOrder.paymentStatus}
                </Badge>
              </div>
              <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
                <span className="text-[#71717A] block mb-1">Razorpay Payment Ref</span>
                <span className="font-mono text-[#F4F4F5] break-all">
                  {inspectedTxn?.providerPaymentId || inspectedOrder.paymentId || '—'}
                </span>
              </div>
            </div>

            {/* Entitlements */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-mono uppercase tracking-[0.08em] text-[#A78BFA]">
                  Order Entitlements ({inspectedEntitlements.length})
                </h4>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={retryMutation.isPending}
                  onClick={() => retryMutation.mutate(inspectedOrder._id)}
                >
                  <HiOutlineRefresh className="w-4 h-4" /> Retry Fulfilment
                </Button>
              </div>

              {inspectedEntitlements.length === 0 ? (
                <p className="text-xs text-[#71717A]">No entitlements linked to this order.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] bg-[#0F0F12] border border-white/[0.08] rounded-lg">
                  {inspectedEntitlements.map((ent) => (
                    <div key={ent._id} className="p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-medium text-[#F4F4F5]">
                          {ent.product?.title || 'Product'}
                        </p>
                        <p className="font-mono text-[#71717A]">
                          {ent.deliveryType} · {ent.purchaseOption} ·{' '}
                          {ent.expiresAt
                            ? `Expires ${dayjs.utc(ent.expiresAt).format('MMM DD, YYYY')} UTC`
                            : 'Lifetime'}
                        </p>
                      </div>
                      <Badge variant={ent.status === 'active' ? 'success' : 'warning'}>
                        {ent.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Refund Control */}
            {inspectedTxn?.providerPaymentId && inspectedOrder.paymentStatus !== 'refunded' && (
              <div className="p-4 rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-[0.08em] text-[#FCA5A5]">
                  Razorpay Refund Control
                </h4>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Refund reason"
                    className="flex-1 px-3 py-2 bg-[#0F0F12] border border-white/[0.1] rounded-lg text-xs text-[#F4F4F5]"
                  />
                  <Button
                    variant="danger"
                    size="sm"
                    loading={refundMutation.isPending}
                    onClick={() =>
                      refundMutation.mutate({
                        orderId: inspectedOrder._id,
                        reason: refundReason,
                      })
                    }
                  >
                    Issue Full Razorpay Refund
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default ManageOrders;
