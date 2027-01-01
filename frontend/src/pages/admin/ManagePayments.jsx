import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import toast from 'react-hot-toast';
import {
  HiOutlineInformationCircle,
  HiSearch,
  HiOutlineCurrencyRupee,
  HiOutlineCheck,
  HiOutlineX,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import DataTable from '../../components/ui/DataTable';
import Pagination from '../../components/ui/Pagination';
import {
  getAllOrders,
  getOrderPaymentInspection,
  initiateRazorpayRefund,
} from '../../services/admin.service';
import {
  approveBuyerRefund,
  getAdminBuyerRefunds,
  rejectBuyerRefund,
} from '../../services/wallet.service';

dayjs.extend(relativeTime);

const ManagePayments = () => {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('razorpay');

  // Razorpay order inspection & refund state
  const [orderIdInput, setOrderIdInput] = useState('');
  const [lookupOrderId, setLookupOrderId] = useState('');
  const [partialAmount, setPartialAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Legacy buyer wallet refunds state
  const [refundStatus, setRefundStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [selectedRefund, setSelectedRefund] = useState(null);
  const [modalAction, setModalAction] = useState(null); // approve | reject
  const [txnRef, setTxnRef] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  const { data: recentOrdersRes } = useQuery({
    queryKey: ['adminOrders'],
    queryFn: async () => await getAllOrders(1, 30),
  });
  const recentOrders = recentOrdersRes?.data || [];

  const {
    data: inspectRes,
    isLoading: inspectLoading,
    refetch: refetchInspection,
  } = useQuery({
    queryKey: ['adminPaymentLookup', lookupOrderId],
    queryFn: async () => await getOrderPaymentInspection(lookupOrderId),
    enabled: Boolean(lookupOrderId),
  });

  const rzpRefundMutation = useMutation({
    mutationFn: async (payload) => await initiateRazorpayRefund(payload),
    onSuccess: () => {
      toast.success('Razorpay refund processed and access revoked.');
      setPartialAmount('');
      setRefundReason('');
      refetchInspection();
      queryClient.invalidateQueries({ queryKey: ['adminOrders'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Razorpay refund failed');
    },
  });

  const { data: walletRefundsRes, isLoading: walletRefundsLoading } = useQuery({
    queryKey: ['adminBuyerRefunds', refundStatus, page],
    queryFn: async () =>
      await getAdminBuyerRefunds({ status: refundStatus, page, limit: 15 }),
    enabled: activeTab === 'wallet_refunds',
  });

  const approveWalletMutation = useMutation({
    mutationFn: async ({ id, payload }) => await approveBuyerRefund(id, payload),
    onSuccess: () => {
      toast.success('Legacy wallet refund marked completed');
      setModalAction(null);
      setSelectedRefund(null);
      setTxnRef('');
      setAdminNote('');
      queryClient.invalidateQueries({ queryKey: ['adminBuyerRefunds'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to approve refund');
    },
  });

  const rejectWalletMutation = useMutation({
    mutationFn: async ({ id, payload }) => await rejectBuyerRefund(id, payload),
    onSuccess: () => {
      toast.success('Refund rejected and balance restored to user ledger');
      setModalAction(null);
      setSelectedRefund(null);
      setRejectReason('');
      queryClient.invalidateQueries({ queryKey: ['adminBuyerRefunds'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to reject refund');
    },
  });

  const inspectedOrder = inspectRes?.data?.order;
  const inspectedTxn = inspectRes?.data?.transaction;

  const handleRazorpayRefund = (e) => {
    e.preventDefault();
    if (!inspectedOrder?._id) return;
    const payload = {
      orderId: inspectedOrder._id,
      ...(partialAmount ? { amount: Number(partialAmount) } : {}),
      ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
    };
    rzpRefundMutation.mutate(payload);
  };

  const walletRefunds = walletRefundsRes?.data || [];
  const pagination = walletRefundsRes?.pagination || { page: 1, pages: 1 };

  const walletColumns = [
    {
      key: 'user',
      label: 'Customer',
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-[#F4F4F5]">{row.user?.name || 'Customer'}</p>
          <p className="text-xs text-[#71717A]">{row.user?.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'upi',
      label: 'UPI ID',
      render: (row) => (
        <code className="text-xs font-mono text-[#A1A1AA]">{row.upiId || '—'}</code>
      ),
    },
    {
      key: 'amount',
      label: 'Amount',
      render: (row) => (
        <span className="font-mono font-semibold text-[#F4F4F5] tabular-nums">
          ₹{Number(row.amount || 0).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <Badge
          variant={
            row.status === 'completed'
              ? 'success'
              : row.status === 'rejected'
              ? 'danger'
              : 'warning'
          }
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) =>
        row.status === 'pending' ? (
          <div className="inline-flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                setSelectedRefund(row);
                setModalAction('approve');
              }}
            >
              <HiOutlineCheck className="w-3.5 h-3.5" /> Approve
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                setSelectedRefund(row);
                setModalAction('reject');
              }}
            >
              <HiOutlineX className="w-3.5 h-3.5" /> Reject
            </Button>
          </div>
        ) : (
          <span className="text-xs font-mono text-[#71717A]">
            {dayjs(row.createdAt).fromNow()}
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853] mb-1">
            Payment Engine &amp; Refunds
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Payments &amp; Refunds
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Inspect Razorpay payment records, issue refunds, and reconcile legacy buyer wallet refund requests.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('razorpay')}
          className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors ${
            activeTab === 'razorpay'
              ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
              : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:text-[#F4F4F5]'
          }`}
        >
          Razorpay Order Inspector &amp; Refunds
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('wallet_refunds')}
          className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors ${
            activeTab === 'wallet_refunds'
              ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
              : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:text-[#F4F4F5]'
          }`}
        >
          Legacy Wallet Refund Queue
        </button>
      </div>

      {activeTab === 'razorpay' ? (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex items-start gap-3 text-xs text-[#BFDBFE]">
            <HiOutlineInformationCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Global transaction pagination (`GET /api/admin/transactions`) is not yet exposed by the backend. Pick a recent order or paste an Order ID to inspect its Razorpay transaction record via `GET /api/payments/razorpay/orders/:orderId` and issue refunds via `POST /api/payments/razorpay/refund`.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (orderIdInput.trim()) setLookupOrderId(orderIdInput.trim());
            }}
            className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 flex flex-col sm:flex-row gap-3"
          >
            <div className="relative flex-1">
              <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderIdInput}
                onChange={(e) => setOrderIdInput(e.target.value)}
                placeholder="Enter Order ID to inspect Razorpay transaction..."
                className="w-full pl-9 pr-3.5 py-2.5 bg-[#0F0F12] border border-white/[0.1] rounded-lg text-sm font-mono text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
              />
            </div>
            <Button type="submit" disabled={!orderIdInput.trim()}>
              Lookup Payment
            </Button>
          </form>

          {recentOrders.length > 0 && (
            <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 space-y-3">
              <h2 className="text-xs font-mono uppercase tracking-[0.08em] text-[#71717A]">
                Recent Orders
              </h2>
              <div className="flex flex-wrap gap-2">
                {recentOrders.slice(0, 12).map((ord) => (
                  <button
                    key={ord._id}
                    type="button"
                    onClick={() => {
                      setOrderIdInput(ord._id);
                      setLookupOrderId(ord._id);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                      lookupOrderId === ord._id
                        ? 'bg-[#00C853]/15 border-[#00C853]/50 text-[#86EFAC]'
                        : 'bg-[#0F0F12] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    #{String(ord._id).slice(-8).toUpperCase()} · ₹{ord.amount || 0} ({ord.paymentStatus})
                  </button>
                ))}
              </div>
            </div>
          )}

          {lookupOrderId && (
            <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-6">
              {inspectLoading ? (
                <p className="text-sm text-[#71717A]">Loading transaction details...</p>
              ) : !inspectedOrder ? (
                <p className="text-sm text-[#FCA5A5]">Order or payment record not found.</p>
              ) : (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                    <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
                      <span className="text-[#71717A] block mb-1">Provider Order ID</span>
                      <code className="text-[#F4F4F5] font-mono break-all">
                        {inspectedTxn?.providerOrderId || inspectedOrder.razorpayOrderId || '—'}
                      </code>
                    </div>
                    <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
                      <span className="text-[#71717A] block mb-1">Provider Payment ID</span>
                      <code className="text-[#F4F4F5] font-mono break-all">
                        {inspectedTxn?.providerPaymentId || inspectedOrder.paymentId || '—'}
                      </code>
                    </div>
                    <div className="p-4 rounded-lg bg-[#0F0F12] border border-white/[0.08]">
                      <span className="text-[#71717A] block mb-1">Payment &amp; Verification</span>
                      <Badge variant={inspectedOrder.paymentStatus === 'refunded' ? 'danger' : 'success'}>
                        {inspectedOrder.paymentStatus}
                      </Badge>
                    </div>
                  </div>

                  {inspectedTxn?.providerPaymentId && inspectedOrder.paymentStatus !== 'refunded' && (
                    <form
                      onSubmit={handleRazorpayRefund}
                      className="p-5 rounded-xl bg-[#0F0F12] border border-white/[0.08] space-y-4"
                    >
                      <h3 className="text-sm font-semibold text-[#F4F4F5]">
                        Initiate Razorpay Refund
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                          type="number"
                          step="0.01"
                          min="1"
                          label="Refund Amount INR (blank = full refund)"
                          value={partialAmount}
                          onChange={(e) => setPartialAmount(e.target.value)}
                          placeholder={`Max ₹${inspectedOrder.amount || 0}`}
                        />
                        <Input
                          label="Refund Reason"
                          value={refundReason}
                          onChange={(e) => setRefundReason(e.target.value)}
                          placeholder="Optional audit reason"
                        />
                      </div>
                      <Button
                        type="submit"
                        variant="danger"
                        size="sm"
                        loading={rzpRefundMutation.isPending}
                      >
                        Execute Razorpay Refund
                      </Button>
                    </form>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Select
              value={refundStatus}
              onChange={(e) => {
                setRefundStatus(e.target.value);
                setPage(1);
              }}
              className="w-48"
            >
              <option value="pending">Pending Refunds</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
            </Select>
          </div>

          <DataTable
            columns={walletColumns}
            data={walletRefunds}
            isLoading={walletRefundsLoading}
            emptyIcon={HiOutlineCurrencyRupee}
            emptyTitle="No legacy refund requests"
            emptyDescription="Legacy customer wallet refund payouts appear here."
          />

          {pagination.pages > 1 && (
            <Pagination
              currentPage={pagination.page}
              totalPages={pagination.pages}
              onPageChange={setPage}
            />
          )}
        </div>
      )}

      {/* Approve / Reject Legacy Wallet Refund Modal */}
      <Modal
        isOpen={!!modalAction && !!selectedRefund}
        onClose={() => setModalAction(null)}
        title={modalAction === 'approve' ? 'Approve Legacy Refund Payout' : 'Reject Refund Payout'}
        size="sm"
      >
        {modalAction === 'approve' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              approveWalletMutation.mutate({
                id: selectedRefund._id,
                payload: { transactionReference: txnRef, adminNote },
              });
            }}
            className="space-y-4"
          >
            <Input
              label="UPI / Bank Reference"
              value={txnRef}
              onChange={(e) => setTxnRef(e.target.value)}
              placeholder="UTR / Reference ID"
              required
            />
            <Input
              label="Admin Note (Optional)"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Processed via NEFT/UPI"
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModalAction(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={approveWalletMutation.isPending}>
                Confirm Paid
              </Button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              rejectWalletMutation.mutate({
                id: selectedRefund._id,
                payload: { rejectionReason: rejectReason },
              });
            }}
            className="space-y-4"
          >
            <Input
              label="Rejection Reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Invalid UPI handle or mismatch"
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModalAction(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={rejectWalletMutation.isPending}>
                Reject &amp; Restore Balance
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default ManagePayments;
