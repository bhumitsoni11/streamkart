import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import {
  HiPlus,
  HiSearch,
  HiOutlineTrash,
  HiOutlineTicket,
  HiOutlineInformationCircle,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable from '../../components/ui/DataTable';
import {
  createAdminCoupon,
  deleteAdminCoupon,
  getAdminCoupons,
  toggleAdminCoupon,
} from '../../services/admin.service';

const emptyCoupon = () => ({
  code: '',
  discountType: 'percentage',
  discountValue: '',
  maxUsage: '50',
  perUserLimit: '1',
  minPurchaseAmount: '',
  maxDiscountAmount: '',
  expiresAt: '',
});

const AdminCoupons = () => {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState(emptyCoupon);
  const [couponToDelete, setCouponToDelete] = useState(null);

  const { data: couponsRes, isLoading } = useQuery({
    queryKey: ['adminCoupons'],
    queryFn: async () => await getAdminCoupons(),
  });
  const coupons = useMemo(() => couponsRes?.data || [], [couponsRes]);

  const createMutation = useMutation({
    mutationFn: async (payload) => await createAdminCoupon(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCoupons'] });
      setIsModalOpen(false);
      setFormData(emptyCoupon());
      toast.success('Coupon created.');
    },
    onError: (error) => {
      toast.error(error.response?.data?.message || 'Failed to create coupon');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async (id) => await toggleAdminCoupon(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCoupons'] });
      toast.success('Coupon status toggled');
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || 'Failed to toggle coupon');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => await deleteAdminCoupon(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminCoupons'] });
      setCouponToDelete(null);
      toast.success('Coupon deleted');
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || 'Failed to delete coupon');
      setCouponToDelete(null);
    },
  });

  const handleCreate = (e) => {
    e.preventDefault();
    if (!formData.code.trim() || !formData.discountValue) {
      return toast.error('Code and discount value are required');
    }

    const payload = {
      code: formData.code.trim().toUpperCase(),
      discountType: formData.discountType,
      discountValue: Number(formData.discountValue),
      maxUsage: Number(formData.maxUsage || 1),
      perUserLimit: Number(formData.perUserLimit || 1),
      ...(formData.minPurchaseAmount !== ''
        ? { minPurchaseAmount: Number(formData.minPurchaseAmount) }
        : {}),
      ...(formData.maxDiscountAmount !== ''
        ? { maxDiscountAmount: Number(formData.maxDiscountAmount) }
        : {}),
      ...(formData.expiresAt ? { expiresAt: new Date(formData.expiresAt).toISOString() } : {}),
    };

    createMutation.mutate(payload);
  };

  const filteredCoupons = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return coupons.filter((c) => {
      const matchesSearch = !q || c.code?.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && c.isActive) ||
        (statusFilter === 'inactive' && !c.isActive);
      return matchesSearch && matchesStatus;
    });
  }, [coupons, searchTerm, statusFilter]);

  const columns = [
    {
      key: 'code',
      label: 'Coupon Code',
      render: (row) => (
        <div>
          <code className="text-sm font-mono font-semibold text-[#F4F4F5]">{row.code}</code>
          {row.minPurchaseAmount > 0 && (
            <p className="text-xs text-[#71717A] font-mono">
              Min spend ₹{row.minPurchaseAmount}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'discount',
      label: 'Discount',
      render: (row) => (
        <span className="font-mono font-semibold text-[#4ADE80] tabular-nums">
          {row.discountType === 'percentage'
            ? `${row.discountValue}% OFF`
            : `₹${row.discountValue} OFF`}
        </span>
      ),
    },
    {
      key: 'usage',
      label: 'Redemptions',
      render: (row) => (
        <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">
          {row.usedCount || 0} / {row.maxUsage || '∞'}
        </span>
      ),
    },
    {
      key: 'expiry',
      label: 'Expiry',
      render: (row) => (
        <span className="font-mono text-xs text-[#A1A1AA]">
          {row.expiresAt ? dayjs(row.expiresAt).format('MMM DD, YYYY') : 'No expiry'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <button
          type="button"
          onClick={() => toggleMutation.mutate(row._id)}
          title="Click to toggle status"
        >
          <Badge variant={row.isActive ? 'success' : 'neutral'}>
            {row.isActive ? 'Active' : 'Inactive'}
          </Badge>
        </button>
      ),
    },
    {
      key: 'actions',
      label: 'Delete',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setCouponToDelete(row)}
          className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors"
          aria-label={`Delete ${row.code}`}
        >
          <HiOutlineTrash className="w-4 h-4" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853] mb-1">
            Promotions
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Coupons &amp; Discounts
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Server-validated percentage and fixed INR coupons with per-user redemption caps.
          </p>
        </div>

        <Button onClick={() => setIsModalOpen(true)}>
          <HiPlus className="w-4 h-4" /> Create Coupon
        </Button>
      </div>

      <div className="p-4 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/25 flex items-start gap-3 text-xs text-[#BFDBFE]">
        <HiOutlineInformationCircle className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Coupons support creation, active/inactive toggling, and deletion via `/api/coupons`. In-place coupon editing (`PUT /api/coupons/:id`) is not yet implemented in the backend API.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by coupon code..."
            className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm font-mono text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
          />
        </div>
        <div className="sm:col-span-4">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredCoupons}
        isLoading={isLoading}
        emptyIcon={HiOutlineTicket}
        emptyTitle="No coupons configured"
        emptyDescription="Create a coupon code to enable promo discounts at checkout."
      />

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Create Promo Coupon"
        size="md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="Coupon Code"
            value={formData.code}
            onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
            placeholder="LAUNCH20"
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Discount Type"
              value={formData.discountType}
              onChange={(e) => setFormData({ ...formData, discountType: e.target.value })}
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed INR (₹)</option>
            </Select>
            <Input
              type="number"
              min="1"
              step="0.01"
              label={formData.discountType === 'percentage' ? 'Percent (1-100)' : 'Amount (INR)'}
              value={formData.discountValue}
              onChange={(e) => setFormData({ ...formData, discountValue: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              type="number"
              min="1"
              label="Max Total Redemptions"
              value={formData.maxUsage}
              onChange={(e) => setFormData({ ...formData, maxUsage: e.target.value })}
            />
            <Input
              type="number"
              min="1"
              label="Per-User Limit"
              value={formData.perUserLimit}
              onChange={(e) => setFormData({ ...formData, perUserLimit: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              type="number"
              min="0"
              label="Min Purchase INR (Optional)"
              value={formData.minPurchaseAmount}
              onChange={(e) => setFormData({ ...formData, minPurchaseAmount: e.target.value })}
            />
            <Input
              type="number"
              min="0"
              label="Max Discount Cap INR (Optional)"
              value={formData.maxDiscountAmount}
              onChange={(e) => setFormData({ ...formData, maxDiscountAmount: e.target.value })}
            />
          </div>

          <Input
            type="date"
            label="Expiry Date (Optional)"
            value={formData.expiresAt}
            onChange={(e) => setFormData({ ...formData, expiresAt: e.target.value })}
          />

          <div className="flex justify-end gap-2 pt-3 border-t border-white/[0.08]">
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Create Coupon
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!couponToDelete}
        onClose={() => setCouponToDelete(null)}
        onConfirm={() => deleteMutation.mutate(couponToDelete._id)}
        title="Delete Coupon"
        description={`Delete coupon "${couponToDelete?.code}"? Historical redemption logs remain preserved.`}
        confirmLabel="Delete Coupon"
        loading={deleteMutation.isPending}
      />
    </div>
  );
};

export default AdminCoupons;
