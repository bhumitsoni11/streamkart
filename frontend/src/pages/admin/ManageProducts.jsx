import { useState, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  HiPlus,
  HiSearch,
  HiOutlinePencil,
  HiOutlineTrash,
  HiOutlineKey,
  HiOutlineUpload,
  HiOutlineCube,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select, { Textarea } from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable from '../../components/ui/DataTable';
import {
  createAdminProduct,
  deleteProductAdmin,
  getAllProducts,
  updateAdminProduct,
  updateProductStatus,
  uploadAdminMedia,
} from '../../services/admin.service';
import {
  D2C_CATEGORY_CATALOG,
  DELIVERY_TYPE_META,
  DURATION_OPTIONS_META,
  getCategoryLabel,
  resolveProductDisplayPricing,
} from '../../utils/catalog';

const DEFAULT_PURCHASE_OPTIONS = () => [
  {
    durationType: '1_week',
    enabled: false,
    price: '',
    originalPrice: '',
    deliveryType: 'file',
    accessRules: {
      maxDownloads: '',
      allowDownload: true,
      licenseType: '',
      allowHostedLink: false,
      limitations: '',
    },
  },
  {
    durationType: '1_month',
    enabled: true,
    price: '499',
    originalPrice: '',
    deliveryType: 'file',
    accessRules: {
      maxDownloads: '5',
      allowDownload: true,
      licenseType: '',
      allowHostedLink: false,
      limitations: '',
    },
  },
  {
    durationType: 'lifetime',
    enabled: false,
    price: '',
    originalPrice: '',
    deliveryType: 'file',
    accessRules: {
      maxDownloads: '',
      allowDownload: true,
      licenseType: '',
      allowHostedLink: false,
      limitations: '',
    },
  },
];

const emptyFormState = () => ({
  title: '',
  shortDescription: '',
  description: '',
  category: 'software',
  tagsText: '',
  featuresText: '',
  images: [],
  imageUrlInput: '',
  featured: false,
  status: 'active',
  purchaseOptions: DEFAULT_PURCHASE_OPTIONS(),
});

const productToFormState = (product) => {
  const existingMap = new Map(
    (product.purchaseOptions || []).map((o) => [o.durationType, o])
  );

  const mappedOptions = ['1_week', '1_month', 'lifetime'].map((dur) => {
    const existing = existingMap.get(dur);
    if (existing) {
      return {
        durationType: dur,
        enabled: existing.enabled !== false,
        price: existing.price !== undefined ? String(existing.price) : '',
        originalPrice: existing.originalPrice !== undefined ? String(existing.originalPrice) : '',
        deliveryType: existing.deliveryType || 'file',
        accessRules: {
          maxDownloads:
            existing.accessRules?.maxDownloads !== null &&
            existing.accessRules?.maxDownloads !== undefined
              ? String(existing.accessRules.maxDownloads)
              : '',
          allowDownload: existing.accessRules?.allowDownload !== false,
          licenseType: existing.accessRules?.licenseType || '',
          allowHostedLink: Boolean(existing.accessRules?.allowHostedLink),
          limitations: existing.accessRules?.limitations || '',
        },
      };
    }

    return {
      durationType: dur,
      enabled: dur === '1_month' && (!product.purchaseOptions || product.purchaseOptions.length === 0),
      price:
        dur === '1_month' && (!product.purchaseOptions || product.purchaseOptions.length === 0)
          ? String(product.price || '')
          : '',
      originalPrice: '',
      deliveryType: 'file',
      accessRules: {
        maxDownloads: '',
        allowDownload: true,
        licenseType: '',
        allowHostedLink: false,
        limitations: '',
      },
    };
  });

  const imgs = Array.isArray(product.images) && product.images.length > 0
    ? product.images
    : product.logo
    ? [product.logo]
    : [];

  return {
    title: product.title || '',
    shortDescription: product.shortDescription || '',
    description: product.description || '',
    category: product.category || 'software',
    tagsText: Array.isArray(product.tags) ? product.tags.join(', ') : '',
    featuresText: Array.isArray(product.features) ? product.features.join('\n') : '',
    images: imgs,
    imageUrlInput: '',
    featured: Boolean(product.featured),
    status: product.status || 'active',
    purchaseOptions: mappedOptions,
  };
};

const ManageProducts = () => {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState(
    searchParams.get('category') || 'all'
  );

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(emptyFormState);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [productToDelete, setProductToDelete] = useState(null);

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['adminProducts'],
    queryFn: async () => {
      const res = await getAllProducts(1, 100);
      return res.data || [];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async ({ id, payload }) => {
      if (id) return await updateAdminProduct(id, payload);
      return await createAdminProduct(payload);
    },
    onSuccess: () => {
      toast.success(editingProduct ? 'Product updated.' : 'D2C product created.');
      queryClient.invalidateQueries({ queryKey: ['adminProducts'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
      setEditorOpen(false);
      setEditingProduct(null);
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || err.message || 'Failed to save product');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }) => await updateProductStatus(id, status),
    onSuccess: () => {
      toast.success('Product status updated');
      queryClient.invalidateQueries({ queryKey: ['adminProducts'] });
    },
    onError: () => {
      toast.error('Failed to update status');
      queryClient.invalidateQueries({ queryKey: ['adminProducts'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id) => await deleteProductAdmin(id),
    onSuccess: () => {
      toast.success('Product removed');
      setProductToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['adminProducts'] });
      queryClient.invalidateQueries({ queryKey: ['adminStats'] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to delete product');
    },
  });

  const openCreateModal = () => {
    setEditingProduct(null);
    setForm(emptyFormState());
    setEditorOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setForm(productToFormState(product));
    setEditorOpen(true);
  };

  const handleUploadImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    setUploadingImage(true);
    try {
      const res = await uploadAdminMedia(
        file,
        'product_image',
        editingProduct?._id || ''
      );
      const url = res?.data?.publicUrl;
      if (!url) throw new Error('R2 upload returned no URL.');
      setForm((prev) => ({
        ...prev,
        images: [...prev.images, url],
      }));
      toast.success('Image uploaded to Cloudflare R2');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = form.imageUrlInput.trim();
    if (!trimmed) return;
    setForm((prev) => ({
      ...prev,
      images: [...prev.images, trimmed],
      imageUrlInput: '',
    }));
  };

  const updatePurchaseOption = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      purchaseOptions: prev.purchaseOptions.map((opt, i) =>
        i === idx ? { ...opt, ...patch } : opt
      ),
    }));
  };

  const updateAccessRule = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      purchaseOptions: prev.purchaseOptions.map((opt, i) =>
        i === idx
          ? {
              ...opt,
              accessRules: { ...opt.accessRules, ...patch },
            }
          : opt
      ),
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      return toast.error('Product title is required');
    }

    const enabledCount = form.purchaseOptions.filter((o) => o.enabled).length;
    if (enabledCount === 0) {
      return toast.error('Enable at least one purchase duration option.');
    }

    const normalizedOptions = [];
    for (const opt of form.purchaseOptions) {
      const hasPrice = opt.price !== '' && !Number.isNaN(Number(opt.price));
      if (!opt.enabled && !hasPrice) continue;
      const numericPrice = Number(opt.price || 0);
      if (opt.enabled && (!hasPrice || numericPrice < 0)) {
        return toast.error(`Enter a valid price for ${DURATION_OPTIONS_META[opt.durationType]?.label}.`);
      }

      const originalVal =
        opt.originalPrice !== '' && !Number.isNaN(Number(opt.originalPrice))
          ? Number(opt.originalPrice)
          : undefined;

      const isFileDelivery = opt.deliveryType === 'file';
      const isHostedDelivery =
        opt.deliveryType === 'hosted_link' || opt.deliveryType === 'external_access';

      normalizedOptions.push({
        durationType: opt.durationType,
        enabled: opt.enabled,
        price: numericPrice,
        ...(originalVal !== undefined ? { originalPrice: originalVal } : {}),
        deliveryType: opt.deliveryType,
        accessRules: {
          accessDurationDays:
            opt.durationType === '1_week' ? 7 : opt.durationType === '1_month' ? 30 : null,
          maxDownloads:
            isFileDelivery && opt.accessRules.maxDownloads !== ''
              ? Number(opt.accessRules.maxDownloads)
              : null,
          allowDownload: isFileDelivery ? Boolean(opt.accessRules.allowDownload) : false,
          licenseType:
            opt.deliveryType === 'license' ? opt.accessRules.licenseType.trim() : '',
          allowHostedLink: isHostedDelivery,
          limitations: opt.accessRules.limitations.trim(),
        },
      });
    }

    const payload = {
      title: form.title.trim(),
      shortDescription: form.shortDescription.trim(),
      description: form.description.trim(),
      category: form.category,
      tags: form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      features: form.featuresText
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean),
      images: form.images,
      ...(form.images[0] ? { logo: form.images[0] } : {}),
      featured: form.featured,
      status: form.status,
      purchaseOptions: normalizedOptions,
    };

    saveMutation.mutate({ id: editingProduct?._id, payload });
  };

  const categories = useMemo(() => {
    const set = new Set([
      ...D2C_CATEGORY_CATALOG.map((c) => c.value),
      ...products.map((p) => p.category).filter(Boolean),
    ]);
    return ['all', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q ||
        p.title?.toLowerCase().includes(q) ||
        p.category?.toLowerCase().includes(q) ||
        p._id?.toLowerCase().includes(q);
      const matchesStatus = selectedStatus === 'all' || p.status === selectedStatus;
      const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [products, searchQuery, selectedStatus, selectedCategory]);

  const columns = [
    {
      key: 'product',
      label: 'Product',
      render: (row) => {
        const thumb = row.images?.[0] || row.logo;
        return (
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#0F0F12] border border-white/[0.08] flex items-center justify-center overflow-hidden shrink-0">
              {thumb ? (
                <img src={thumb} alt={row.title} className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs font-mono font-bold text-[#00C853]">
                  {row.title?.[0]?.toUpperCase() || 'P'}
                </span>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#F4F4F5] truncate max-w-[240px]">
                {row.title}
              </p>
              <p className="text-xs text-[#71717A] font-mono">
                {getCategoryLabel(row.category)}
                {row.isLegacy ? ' · Legacy' : ' · D2C'}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'pricing',
      label: 'Starting Price',
      render: (row) => {
        const info = resolveProductDisplayPricing(row);
        return (
          <div className="font-mono tabular-nums">
            <span className="text-sm font-semibold text-[#F4F4F5]">
              ₹{info.price.toLocaleString('en-IN')}
            </span>
            <p className="text-[11px] text-[#71717A]">
              {info.optionCount > 0
                ? `${info.optionCount} plan${info.optionCount > 1 ? 's' : ''}`
                : 'Base price'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'delivery',
      label: 'Delivery Mode',
      render: (row) => {
        const enabled = (row.purchaseOptions || []).filter((o) => o.enabled);
        const deliveryTypes = Array.from(
          new Set(enabled.map((o) => o.deliveryType).filter(Boolean))
        );
        return (
          <div className="flex flex-wrap gap-1">
            {deliveryTypes.length > 0 ? (
              deliveryTypes.map((dt) => (
                <Badge key={dt} variant="neutral" size="sm">
                  {DELIVERY_TYPE_META[dt]?.shortLabel || dt}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-[#71717A]">—</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <select
          value={row.status || 'active'}
          onChange={(e) => statusMutation.mutate({ id: row._id, status: e.target.value })}
          className="bg-[#0F0F12] border border-white/[0.1] rounded-md px-2.5 py-1 text-xs font-medium text-[#F4F4F5] focus:outline-none focus:border-[#00C853]"
        >
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="inactive">Inactive</option>
        </select>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <Link
            to={`/admin/inventory?productId=${row._id}`}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#4ADE80] hover:bg-[#1F1F26] transition-colors"
            title="Manage files, license keys & hosted links"
          >
            <HiOutlineKey className="w-4 h-4" />
          </Link>
          <button
            type="button"
            onClick={() => openEditModal(row)}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F26] transition-colors"
            title="Edit product"
          >
            <HiOutlinePencil className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setProductToDelete(row)}
            className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors"
            title="Delete product"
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
            Catalog Management
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            D2C Products
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Create and manage StreamKart-owned digital products, duration plans, and delivery rules.
          </p>
        </div>

        <Button onClick={openCreateModal}>
          <HiPlus className="w-4 h-4" /> Add Product
        </Button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-6 relative">
          <HiSearch className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products by title, category, or ID..."
            className="w-full pl-9 pr-3.5 py-2.5 bg-[#16161A] border border-white/[0.08] rounded-lg text-sm text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
          />
        </div>
        <div className="sm:col-span-3">
          <Select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="all">All Categories</option>
            {categories
              .filter((c) => c !== 'all')
              .map((cat) => (
                <option key={cat} value={cat}>
                  {getCategoryLabel(cat)}
                </option>
              ))}
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="inactive">Inactive</option>
          </Select>
        </div>
      </div>

      {/* Product Table */}
      <DataTable
        columns={columns}
        data={filteredProducts}
        isLoading={isLoading}
        emptyIcon={HiOutlineCube}
        emptyTitle="No products match filters"
        emptyDescription="Add a new D2C product or adjust search/status filters."
      />

      {/* Structured 6-Section Add/Edit Product Modal */}
      <Modal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingProduct ? `Edit: ${editingProduct.title}` : 'Create D2C Digital Product'}
        subtitle="Configure pricing options, delivery type rules, and R2 media assets."
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 1. Basic Information */}
          <section className="space-y-4">
            <h4 className="text-xs font-mono uppercase tracking-[0.1em] text-[#4ADE80]">
              1. Basic Information
            </h4>
            <Input
              label="Product Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. StreamKart Dev Starter Kit"
              required
            />
            <Input
              label="Short Description"
              value={form.shortDescription}
              onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
              placeholder="One-line summary shown in catalog cards"
            />
            <Textarea
              label="Full Description"
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Detailed overview, what's included, and usage instructions..."
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Tags (comma separated)"
                value={form.tagsText}
                onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                placeholder="react, cli, automation"
              />
              <Textarea
                label="Key Features (one per line)"
                rows={3}
                value={form.featuresText}
                onChange={(e) => setForm({ ...form, featuresText: e.target.value })}
                placeholder={"Source files included\nCommercial license"}
              />
            </div>
          </section>

          {/* 2. Category */}
          <section className="space-y-3 pt-4 border-t border-white/[0.08]">
            <h4 className="text-xs font-mono uppercase tracking-[0.1em] text-[#4ADE80]">
              2. Category
            </h4>
            <Select
              label="Storefront Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {D2C_CATEGORY_CATALOG.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </Select>
          </section>

          {/* 3 & 4. Pricing, Purchase Options & Conditional Delivery Config */}
          <section className="space-y-4 pt-4 border-t border-white/[0.08]">
            <div>
              <h4 className="text-xs font-mono uppercase tracking-[0.1em] text-[#4ADE80]">
                3 &amp; 4. Purchase Options &amp; Delivery Configuration
              </h4>
              <p className="text-xs text-[#A1A1AA] mt-1">
                Enable 1 Week, 1 Month (calendar month), or Lifetime plans independently with delivery-specific rules.
              </p>
            </div>

            <div className="space-y-3">
              {form.purchaseOptions.map((opt, idx) => {
                const meta = DURATION_OPTIONS_META[opt.durationType];
                const isFile = opt.deliveryType === 'file';
                const isLicense = opt.deliveryType === 'license';
                const isHosted =
                  opt.deliveryType === 'hosted_link' || opt.deliveryType === 'external_access';

                return (
                  <div
                    key={opt.durationType}
                    className={`p-4 rounded-xl border transition-colors ${
                      opt.enabled
                        ? 'bg-[#0F0F12] border-[#00C853]/40'
                        : 'bg-[#0F0F12]/50 border-white/[0.06] opacity-80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                      <label className="inline-flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={opt.enabled}
                          onChange={(e) =>
                            updatePurchaseOption(idx, { enabled: e.target.checked })
                          }
                          className="rounded border-white/20 bg-[#16161A] text-[#00C853] focus:ring-[#00C853]"
                        />
                        <span className="text-sm font-semibold text-[#F4F4F5]">
                          {meta.label}
                        </span>
                        <span className="text-xs text-[#71717A] font-mono">
                          ({meta.cadenceNote})
                        </span>
                      </label>
                      <Badge variant={opt.enabled ? 'purple' : 'neutral'} size="sm">
                        {opt.enabled ? 'Enabled' : 'Disabled'}
                      </Badge>
                    </div>

                    {opt.enabled && (
                      <div className="space-y-3 pt-2 border-t border-white/[0.06]">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            label="Price (INR)"
                            value={opt.price}
                            onChange={(e) =>
                              updatePurchaseOption(idx, { price: e.target.value })
                            }
                            placeholder="499"
                            required
                          />
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            label="Original Price (Optional)"
                            value={opt.originalPrice}
                            onChange={(e) =>
                              updatePurchaseOption(idx, { originalPrice: e.target.value })
                            }
                            placeholder="999"
                          />
                          <Select
                            label="Delivery Type"
                            value={opt.deliveryType}
                            onChange={(e) =>
                              updatePurchaseOption(idx, { deliveryType: e.target.value })
                            }
                          >
                            <option value="file">Digital File (Cloudflare R2)</option>
                            <option value="license">License Key Inventory</option>
                            <option value="hosted_link">Hosted Link</option>
                            <option value="external_access">External Access URL</option>
                          </Select>
                        </div>

                        {/* Conditional Delivery Rules */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                          {isFile && (
                            <Input
                              type="number"
                              min="1"
                              label="Max Downloads Per Purchase (Blank = unlimited)"
                              value={opt.accessRules.maxDownloads}
                              onChange={(e) =>
                                updateAccessRule(idx, { maxDownloads: e.target.value })
                              }
                              placeholder="e.g. 5"
                            />
                          )}
                          {isLicense && (
                            <Input
                              label="License Type Label"
                              value={opt.accessRules.licenseType}
                              onChange={(e) =>
                                updateAccessRule(idx, { licenseType: e.target.value })
                              }
                              placeholder="e.g. Single-Seat Key"
                            />
                          )}
                          {isHosted && (
                            <div className="text-xs text-[#A1A1AA] bg-[#16161A] border border-white/[0.06] rounded-lg px-3 py-2.5 flex items-center">
                              Hosted / External URLs are attached per product in Digital Inventory after saving.
                            </div>
                          )}
                          <Input
                            label="Access Limitations / Notes"
                            value={opt.accessRules.limitations}
                            onChange={(e) =>
                              updateAccessRule(idx, { limitations: e.target.value })
                            }
                            placeholder="Optional terms shown to buyers"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 5. Product Media */}
          <section className="space-y-3 pt-4 border-t border-white/[0.08]">
            <h4 className="text-xs font-mono uppercase tracking-[0.1em] text-[#4ADE80]">
              5. Product Media (Cloudflare R2)
            </h4>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="file"
                accept="image/*"
                ref={fileInputRef}
                onChange={handleUploadImage}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={uploadingImage}
                onClick={() => fileInputRef.current?.click()}
              >
                <HiOutlineUpload className="w-4 h-4" /> Upload Image to R2
              </Button>
              <div className="flex-1 flex gap-2 min-w-[240px]">
                <input
                  type="url"
                  value={form.imageUrlInput}
                  onChange={(e) => setForm({ ...form, imageUrlInput: e.target.value })}
                  placeholder="Or paste HTTPS image URL..."
                  className="flex-1 px-3 py-1.5 bg-[#0F0F12] border border-white/[0.1] rounded-lg text-xs text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#00C853]"
                />
                <Button type="button" variant="secondary" size="sm" onClick={handleAddImageUrl}>
                  Add URL
                </Button>
              </div>
            </div>

            {form.images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 pt-2">
                {form.images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="relative aspect-square rounded-lg bg-[#0F0F12] border border-white/[0.08] overflow-hidden group"
                  >
                    <img src={url} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          images: prev.images.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#0A0A0C]/85 text-[10px] text-[#FCA5A5] opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 6. Availability & Publishing */}
          <section className="space-y-3 pt-4 border-t border-white/[0.08]">
            <h4 className="text-xs font-mono uppercase tracking-[0.1em] text-[#4ADE80]">
              6. Availability &amp; Publishing
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <Select
                label="Publishing Status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active (Visible on Storefront)</option>
                <option value="draft">Draft (Hidden while configuring)</option>
                <option value="inactive">Inactive (Archived)</option>
              </Select>

              <label className="inline-flex items-center gap-2.5 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  className="rounded border-white/20 bg-[#16161A] text-[#00C853] focus:ring-[#00C853]"
                />
                <span className="text-sm text-[#F4F4F5]">Feature on Homepage</span>
              </label>
            </div>
          </section>

          <div className="flex justify-end gap-3 pt-4 border-t border-white/[0.08]">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saveMutation.isPending}>
              {editingProduct ? 'Save Product Changes' : 'Publish D2C Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!productToDelete}
        onClose={() => setProductToDelete(null)}
        onConfirm={() => deleteMutation.mutate(productToDelete._id)}
        title="Delete Product"
        description={`Remove "${productToDelete?.title}" from catalog management? Historical orders keep snapshot metadata.`}
        confirmLabel="Delete Product"
        loading={deleteMutation.isPending}
      />
    </div>
  );
};

export default ManageProducts;
