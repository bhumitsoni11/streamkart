import { useState, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  HiPlus,
  HiSearch,
  HiOutlinePencil,
  HiOutlineTrash,
  HiOutlineUpload,
  HiOutlineGift,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select, { Textarea } from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable from '../../components/ui/DataTable';
import {
  createAdminBundle,
  deleteAdminBundle,
  getAdminBundles,
  getAllProducts,
  updateAdminBundle,
  uploadAdminMedia,
} from '../../services/admin.service';
import { DURATION_OPTIONS_META } from '../../utils/catalog';

const BUNDLE_CATEGORIES = [
  { value: 'bundles', label: 'General Bundles' },
  { value: 'software-bundles', label: 'Software Bundles' },
  { value: 'ai-tools-bundles', label: 'AI & Productivity Bundles' },
  { value: 'templates-bundles', label: 'Templates & Dev Bundles' },
  { value: 'custom-bundles', label: 'Custom Curated Bundles' },
];

const emptyBundleForm = () => ({
  title: '',
  description: '',
  category: 'bundles',
  visibility: 'public',
  enabled: true,
  thumbnail: '',
  selectedProductIds: [],
  purchaseOptions: [
    { durationType: '1_week', enabled: false, price: '' },
    { durationType: '1_month', enabled: true, price: '' },
    { durationType: 'lifetime', enabled: false, price: '' },
  ],
});

const AdminBundles = () => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBundle, setEditingBundle] = useState(null);
  const [form, setForm] = useState(emptyBundleForm);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [bundleToDelete, setBundleToDelete] = useState(null);

  const { data: bundleRes, isLoading } = useQuery({
    queryKey: ['adminBundles'],
    queryFn: async () => await getAdminBundles(),
  });

  const { data: productsRes } = useQuery({
    queryKey: ['adminProducts'],
    queryFn: async () => await getAllProducts(1, 100),
  });

  const bundles = useMemo(() => bundleRes?.data || [], [bundleRes]);
  const d2cActiveProducts = useMemo(
    () =>
      (productsRes?.data || []).filter(
        (p) => p.status === 'active' && !p.isLegacy && Array.isArray(p.purchaseOptions) && p.purchaseOptions.length > 0
      ),
    [productsRes]
  );

  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      if (id) return await updateAdminBundle(id, payload);
      return await createAdminBundle(payload);
    },
    onSuccess: () => {
      toast.success(editingBundle ? 'Bundle updated.' : 'D2C bundle created.');
      queryClient.invalidateQueries({ queryKey: ['adminBundles'] });
      queryClient.invalidateQueries({ queryKey: ['publicBundles'] });
      setEditorOpen(false);
      setEditingBundle(null);
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || err.message || 'Failed to save bundle');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => await deleteAdminBundle(id),
    onSuccess: () => {
      toast.success('Bundle deleted');
      setBundleToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['adminBundles'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to delete bundle');
    },
  });

  const openCreateModal = () => {
    setEditingBundle(null);
    setForm(emptyBundleForm());
    setEditorOpen(true);
  };

  const openEditModal = (bundle) => {
    setEditingBundle(bundle);
    const incIds = (bundle.includedProducts || [])
      .map((entry) => (typeof entry.product === 'object' ? entry.product?._id : entry.product))
      .filter(Boolean);

    const optMap = new Map(
      (bundle.purchaseOptions || []).map((o) => [o.durationType, o])
    );

    setForm({
      title: bundle.title || '',
      description: bundle.description || '',
      category: bundle.category || 'bundles',
      visibility: bundle.visibility || 'public',
      enabled: bundle.enabled !== false,
      thumbnail: bundle.thumbnail || bundle.images?.[0] || '',
      selectedProductIds: incIds,
      purchaseOptions: ['1_week', '1_month', 'lifetime'].map((dur) => {
        const match = optMap.get(dur);
        return {
          durationType: dur,
          enabled: match ? match.enabled !== false : false,
          price: match ? String(match.price ?? '') : '',
        };
      }),
    });
    setEditorOpen(true);
  };

  const toggleIncludedProduct = (productId) => {
    setForm((prev) => {
      const exists = prev.selectedProductIds.includes(productId);
      return {
        ...prev,
        selectedProductIds: exists
          ? prev.selectedProductIds.filter((id) => id !== productId)
          : [...prev.selectedProductIds, productId],
      };
    });
  };

  const combinedPricePreview = useMemo(() => {
    const selected = d2cActiveProducts.filter((p) =>
      form.selectedProductIds.includes(p._id)
    );
    const totals = {};
    for (const dur of ['1_week', '1_month', 'lifetime']) {
      let valid = selected.length > 0;
      let sum = 0;
      for (const p of selected) {
        const matched = (p.purchaseOptions || []).find(
          (po) => po.durationType === dur && po.enabled
        );
        if (!matched) {
          valid = false;
          break;
        }
        sum += Number(matched.price || 0);
      }
      totals[dur] = { valid, sum: Number(sum.toFixed(2)) };
    }
    return totals;
  }, [d2cActiveProducts, form.selectedProductIds]);

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setUploadingCover(true);
    try {
      const res = await uploadAdminMedia(file, 'bundle_image', editingBundle?._id || '');
      const url = res?.data?.publicUrl;
      if (!url) throw new Error('Upload failed');
      setForm((prev) => ({ ...prev, thumbnail: url }));
      toast.success('Bundle image uploaded to Cloudflare R2');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Image upload failed');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error('Bundle title is required');
    if (form.selectedProductIds.length < 2) {
      return toast.error('Select at least 2 active D2C products for a bundle.');
    }

    const enabledOptions = form.purchaseOptions.filter((o) => o.enabled);
    if (enabledOptions.length === 0) {
      return toast.error('Enable at least one duration tier.');
    }

    const normalizedOptions = [];
    for (const opt of form.purchaseOptions) {
      if (!opt.enabled) continue;
      const num = Number(opt.price);
      if (!opt.price || Number.isNaN(num) || num < 0) {
        return toast.error(`Enter a valid INR price for ${DURATION_OPTIONS_META[opt.durationType]?.label}.`);
      }
      normalizedOptions.push({
        durationType: opt.durationType,
        price: num,
        enabled: true,
      });
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category,
      visibility: form.visibility,
      enabled: form.enabled,
      ...(form.thumbnail ? { thumbnail: form.thumbnail, images: [form.thumbnail] } : {}),
      includedProducts: form.selectedProductIds.map((id) => ({ product: id })),
      purchaseOptions: normalizedOptions,
    };

    saveMutation.mutate({ id: editingBundle?._id, payload });
  };

  const filteredBundles = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return bundles.filter((b) => {
      const matchesSearch =
        !q ||
        b.title?.toLowerCase().includes(q) ||
        b.category?.toLowerCase().includes(q) ||
        b._id?.toLowerCase().includes(q);
      const isEnabled = b.enabled !== false && b.status === 'active';
      const matchesStatus =
        selectedStatus === 'all' ||
        (selectedStatus === 'active' && isEnabled) ||
        (selectedStatus === 'disabled' && !isEnabled);
      return matchesSearch && matchesStatus;
    });
  }, [bundles, searchQuery, selectedStatus]);

  const columns = [
    {
      key: 'bundle',
      label: 'Bundle',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#F4F4F5] truncate max-w-[260px]">
            {row.title}
          </p>
          <p className="text-xs text-[#71717A] font-mono">
            {(row.includedProducts || row.products || []).length} included products ·{' '}
            {row.visibility || 'public'}
          </p>
        </div>
      ),
    },
    {
      key: 'pricing',
      label: 'Bundle Price',
      render: (row) => (
        <div className="font-mono tabular-nums">
          <span className="text-sm font-semibold text-[#F4F4F5]">
            ₹{Number(row.bundlePrice || 0).toLocaleString('en-IN')}
          </span>
          {row.originalPrice > row.bundlePrice && (
            <span className="text-xs text-[#71717A] line-through ml-2">
              ₹{Number(row.originalPrice).toLocaleString('en-IN')}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => {
        const active = row.enabled !== false && row.status === 'active';
        return (
          <Badge variant={active ? 'success' : 'neutral'}>
            {active ? 'Active' : 'Disabled'}
          </Badge>
        );
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEditModal(row)}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors"
            title="Edit bundle"
          >
            <HiOutlinePencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setBundleToDelete(row)}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors"
            title="Delete bundle"
          >
            <HiOutlineTrash className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853] mb-1">
            Bundled Packaging
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            D2C Bundles
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Combine 2 or more active D2C products with server-validated savings.
          </p>
        </div>

        <Button onClick={openCreateModal}>
          <HiPlus className="w-4 h-4" /> Create Bundle
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search bundles by title, category, or ID..."
            className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
          />
        </div>
        <div className="sm:col-span-4">
          <Select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="disabled">Disabled</option>
          </Select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={filteredBundles}
        isLoading={isLoading}
        emptyIcon={HiOutlineGift}
        emptyTitle="No bundles configured"
        emptyDescription="Create a curated bundle from 2+ active D2C products."
      />

      {/* Bundle Create/Edit Modal */}
      <Modal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingBundle ? `Edit Bundle: ${editingBundle.title}` : 'Create D2C Bundle'}
        subtitle="Each enabled duration requires every selected product to share that enabled duration."
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Bundle Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Full-Stack Builder Pack"
              required
            />
            <Select
              label="Bundle Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {BUNDLE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </Select>
          </div>

          <Textarea
            label="Description"
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Describe what customers receive in this bundle..."
          />

          {/* Included D2C Products */}
          <div className="space-y-2.5">
            <label className="text-xs font-mono uppercase tracking-[0.08em] text-[#4ADE80] block">
              Included D2C Products ({form.selectedProductIds.length} selected — min 2)
            </label>
            {d2cActiveProducts.length === 0 ? (
              <p className="text-xs text-[#F59E0B] p-3 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/25">
                No active D2C products found. Create active D2C products first.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto p-1">
                {d2cActiveProducts.map((p) => {
                  const checked = form.selectedProductIds.includes(p._id);
                  return (
                    <label
                      key={p._id}
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#00C853]/10 border-[#00C853]/45'
                          : 'bg-[#0F0F12] border-white/[0.08] hover:border-white/[0.16]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleIncludedProduct(p._id)}
                        className="mt-0.5 rounded border-white/20 bg-[#16161A] text-[#00C853]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#F4F4F5] truncate">{p.title}</p>
                        <p className="text-[11px] font-mono text-[#71717A] mt-0.5">
                          {(p.purchaseOptions || [])
                            .filter((o) => o.enabled)
                            .map((o) => `${DURATION_OPTIONS_META[o.durationType]?.shortLabel}: ₹${o.price}`)
                            .join(' · ')}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bundle Pricing by Duration */}
          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <label className="text-xs font-mono uppercase tracking-[0.08em] text-[#4ADE80] block">
              Bundle Purchase Options
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {form.purchaseOptions.map((opt, idx) => {
                const preview = combinedPricePreview[opt.durationType];
                return (
                  <div
                    key={opt.durationType}
                    className={`p-3.5 rounded-xl border ${
                      opt.enabled
                        ? 'bg-[#0F0F12] border-[#00C853]/40'
                        : 'bg-[#0F0F12]/50 border-white/[0.06] opacity-75'
                    }`}
                  >
                    <label className="inline-flex items-center gap-2 cursor-pointer mb-2">
                      <input
                        type="checkbox"
                        checked={opt.enabled}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            purchaseOptions: prev.purchaseOptions.map((o, i) =>
                              i === idx ? { ...o, enabled: e.target.checked } : o
                            ),
                          }))
                        }
                        className="rounded border-white/20 bg-[#16161A] text-[#00C853]"
                      />
                      <span className="text-xs font-semibold text-[#F4F4F5]">
                        {DURATION_OPTIONS_META[opt.durationType]?.label}
                      </span>
                    </label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={opt.price}
                      disabled={!opt.enabled}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          purchaseOptions: prev.purchaseOptions.map((o, i) =>
                            i === idx ? { ...o, price: e.target.value } : o
                          ),
                        }))
                      }
                      placeholder="Bundle price INR"
                    />
                    {form.selectedProductIds.length > 0 && (
                      <p className="text-[11px] font-mono text-[#71717A] mt-1.5">
                        {preview?.valid
                          ? `Max value: ₹${preview.sum}`
                          : 'Missing option on a product'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Media & Visibility */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/[0.08] items-end">
            <div className="sm:col-span-2 flex gap-2 items-end">
              <div className="flex-1">
                <Input
                  label="Cover Thumbnail URL"
                  value={form.thumbnail}
                  onChange={(e) => setForm({ ...form, thumbnail: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                onChange={handleCoverUpload}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                loading={uploadingCover}
                onClick={() => fileInputRef.current?.click()}
              >
                <HiOutlineUpload className="w-4 h-4" /> R2
              </Button>
            </div>

            <Select
              label="Visibility"
              value={form.visibility}
              onChange={(e) => setForm({ ...form, visibility: e.target.value })}
            >
              <option value="public">Public</option>
              <option value="hidden">Hidden</option>
            </Select>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-white/[0.08]">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveMutation.isPending}>
              {editingBundle ? 'Save Bundle' : 'Publish Bundle'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={!!bundleToDelete}
        onClose={() => setBundleToDelete(null)}
        onConfirm={() => deleteMutation.mutate(bundleToDelete._id)}
        title="Delete Bundle"
        description={`Delete "${bundleToDelete?.title}"? Existing historical bundle purchases remain preserved.`}
        confirmLabel="Delete Bundle"
        loading={deleteMutation.isPending}
      />
    </div>
  );
};

export default AdminBundles;
