import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  HiOutlineCreditCard,
  HiOutlineRefresh,
  HiOutlineArrowSmUp,
  HiOutlineArrowSmDown,
  HiOutlineInformationCircle,
} from 'react-icons/hi';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { getBuyerWallet, requestWithdrawal } from '../../services/wallet.service';
import useAuthStore from '../../store/authStore';
import { useSocket } from '../../context/SocketContext';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';

dayjs.extend(relativeTime);

const BuyerWallet = () => {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const { socket } = useSocket();

  const [activeTab, setActiveTab] = useState('all');
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawUpiId, setWithdrawUpiId] = useState('');
  const [withdrawName, setWithdrawName] = useState(user?.name || '');

  const { data: walletData, isLoading, refetch } = useQuery({
    queryKey: ['buyerWallet'],
    queryFn: async () => {
      const res = await getBuyerWallet();
      return res.data;
    },
    refetchInterval: 30000,
  });

  useEffect(() => {
    if (!socket) return;
    const handleRefresh = () => queryClient.invalidateQueries({ queryKey: ['buyerWallet'] });
    const handleRefundApproved = (data) => {
      queryClient.invalidateQueries({ queryKey: ['buyerWallet'] });
      toast.success(`Refund of ₹${data.amount} sent to ${data.upiId}.`);
    };
    const handleRefundRejected = (data) => {
      queryClient.invalidateQueries({ queryKey: ['buyerWallet'] });
      toast.error(`Refund request for ₹${data.amount} was declined and returned to balance.`);
    };

    socket.on('wallet_updated', handleRefresh);
    socket.on('buyer_refund_approved', handleRefundApproved);
    socket.on('buyer_refund_rejected', handleRefundRejected);

    return () => {
      socket.off('wallet_updated', handleRefresh);
      socket.off('buyer_refund_approved', handleRefundApproved);
      socket.off('buyer_refund_rejected', handleRefundRejected);
    };
  }, [socket, queryClient]);

  const withdrawMutation = useMutation({
    mutationFn: async ({ amount, upiId, beneficiaryName }) => {
      return await requestWithdrawal({ amount, upiId, beneficiaryName });
    },
    onSuccess: () => {
      toast.success('Refund payout request submitted.');
      setShowWithdrawModal(false);
      setWithdrawAmount('');
      setWithdrawUpiId('');
      queryClient.invalidateQueries({ queryKey: ['buyerWallet'] });
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || 'Failed to submit refund request.');
    },
  });

  const handleWithdrawSubmit = (e) => {
    e.preventDefault();
    const num = Number(withdrawAmount);
    const balance = Number(walletData?.walletBalance || 0);

    if (isNaN(num) || num <= 0) {
      return toast.error('Enter a valid amount');
    }
    if (num > balance) {
      return toast.error(`Exceeds refundable balance of ₹${balance}`);
    }
    if (!withdrawUpiId.trim() || !withdrawUpiId.includes('@')) {
      return toast.error('Enter a valid UPI ID (e.g. name@bank)');
    }

    withdrawMutation.mutate({
      amount: num,
      upiId: withdrawUpiId.trim(),
      beneficiaryName: withdrawName.trim(),
    });
  };

  const stats = walletData?.stats || {
    availableBalance: 0,
    totalTopup: 0,
    totalSpent: 0,
    totalWithdrawn: 0,
    pendingWithdrawal: 0,
  };

  const activity = walletData?.activity || [];
  const filteredActivity = activity.filter((item) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'withdrawals') return item.type === 'withdrawal';
    if (activeTab === 'purchases') return item.type === 'purchase';
    if (activeTab === 'topups') return item.type === 'topup';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
            Legacy Ledger
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Refund Ledger &amp; Wallet History
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Existing wallet balances are preserved for historical accounting and eligible direct UPI refund withdrawals.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => refetch()}>
          <HiOutlineRefresh className="w-4 h-4" /> Refresh
        </Button>
      </div>

      {/* Refund-only notice */}
      <div className="p-4 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex items-start gap-3 text-xs text-[#BFDBFE]">
        <HiOutlineInformationCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          All new purchases use direct Razorpay checkout in INR. Wallet top-ups are discontinued; remaining historical balances can be requested as a refund payout below.
        </p>
      </div>

      {/* Balance Summary */}
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.08em] text-[#71717A]">
            <HiOutlineCreditCard className="w-4 h-4 text-[#00C853]" /> Refundable Balance
          </div>
          <p className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-[#F4F4F5]">
            ₹{isLoading ? '...' : Number(walletData?.walletBalance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
        </div>

        <Button
          onClick={() => setShowWithdrawModal(true)}
          disabled={Number(walletData?.walletBalance || 0) <= 0}
        >
          <HiOutlineArrowSmUp className="w-4 h-4" /> Request Refund Payout
        </Button>
      </div>

      {/* Quick Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-4">
          <span className="text-xs text-[#71717A] block mb-1">Historical Credits</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#F4F4F5]">
            ₹{Number(stats.totalTopup || 0).toLocaleString()}
          </span>
        </div>
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-4">
          <span className="text-xs text-[#71717A] block mb-1">Historical Spend</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#F4F4F5]">
            ₹{Number(stats.totalSpent || 0).toLocaleString()}
          </span>
        </div>
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-4">
          <span className="text-xs text-[#71717A] block mb-1">Refunded Out</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#10B981]">
            ₹{Number(stats.totalWithdrawn || 0).toLocaleString()}
          </span>
        </div>
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-4">
          <span className="text-xs text-[#71717A] block mb-1">Pending Payout</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#F59E0B]">
            ₹{Number(stats.pendingWithdrawal || 0).toLocaleString()}
          </span>
        </div>
      </div>

      {/* Ledger Filter & Activity */}
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <h2 className="text-sm font-semibold text-[#F4F4F5]">Transaction History</h2>
          <div className="flex gap-1.5">
            {['all', 'withdrawals', 'purchases', 'topups'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  activeTab === tab
                    ? 'bg-[#00C853] text-[#050A06] font-semibold'
                    : 'bg-[#0F0F12] text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-white/[0.06]">
          {filteredActivity.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#71717A]">
              No ledger entries in this category.
            </div>
          ) : (
            filteredActivity.map((item, idx) => {
              const isCredit = item.type === 'topup' || item.direction === 'credit';
              return (
                <div key={item._id || idx} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#0F0F12] border border-white/[0.08] flex items-center justify-center shrink-0">
                      {isCredit ? (
                        <HiOutlineArrowSmDown className="w-4 h-4 text-[#10B981]" />
                      ) : (
                        <HiOutlineArrowSmUp className="w-4 h-4 text-[#A1A1AA]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F4F4F5] truncate">
                        {item.description || item.title || item.type}
                      </p>
                      <p className="text-xs text-[#71717A] font-mono">
                        {item.createdAt ? dayjs(item.createdAt).fromNow() : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-mono font-semibold tabular-nums ${
                        isCredit ? 'text-[#10B981]' : 'text-[#F4F4F5]'
                      }`}
                    >
                      {isCredit ? '+' : '-'}₹{Number(item.amount || 0).toLocaleString()}
                    </p>
                    {item.status && (
                      <Badge variant="neutral" size="sm" className="mt-1">
                        {item.status}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Refund Withdrawal Modal */}
      <Modal
        isOpen={showWithdrawModal}
        onClose={() => setShowWithdrawModal(false)}
        title="Request Refund Payout"
        size="md"
      >
        <form onSubmit={handleWithdrawSubmit} className="space-y-4">
          <Input
            type="number"
            step="0.01"
            min="1"
            max={walletData?.walletBalance || 0}
            label="Refund Amount (INR)"
            value={withdrawAmount}
            onChange={(e) => setWithdrawAmount(e.target.value)}
            placeholder={`Max ₹${Number(walletData?.walletBalance || 0).toFixed(2)}`}
            required
          />
          <Input
            label="UPI ID"
            value={withdrawUpiId}
            onChange={(e) => setWithdrawUpiId(e.target.value)}
            placeholder="yourname@okhdfcbank"
            required
          />
          <Input
            label="Beneficiary Name"
            value={withdrawName}
            onChange={(e) => setWithdrawName(e.target.value)}
            placeholder="Account holder name"
            required
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
            <Button type="button" variant="secondary" onClick={() => setShowWithdrawModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={withdrawMutation.isPending}>
              Submit Refund Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default BuyerWallet;
