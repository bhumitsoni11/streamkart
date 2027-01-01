import { useState, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  HiOutlineCloudUpload,
  HiOutlineKey,
  HiOutlineLink,
  HiOutlineTrash,
  HiOutlineRefresh,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select, { Textarea } from '../../components/ui/Select';
import Badge from '../../components/ui/Badge';
import DataTable from '../../components/ui/DataTable';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import {
  createHostedOrExternalAsset,
  deleteDigitalAsset,
  getAllProducts,
  getLicenseKeyInventory,
  getProductAssets,
  importLicenseKeys,
  toggleDigitalAsset,
  uploadDigitalAssetFile,
} from '../../services/admin.service';

const TABS = [
  { id: 'files', label: 'Cloudflare R2 Files', icon: HiOutlineCloudUpload },
  { id: 'licenses', label: 'License Keys', icon: HiOutlineKey },
  { id: 'hosted', label: 'Hosted Links & External Access', icon: HiOutlineLink },
];

const AdminInventory = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const fileInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('files');
  const [selectedProductId, setSelectedProductId] = useState(
    searchParams.get('productId') || ''
  );

  // R2 upload state
  const [fileDuration, setFileDuration] = useState('');
  const [fileVersion, setFileVersion] = useState('1.0.0');
  const [uploadingFile, setUploadingFile] = useState(false);

  // Hosted link state
  const [hostedType, setHostedType] = useState('hosted_link');
  const [externalUrl, setExternalUrl] = useState('');
  const [hostedDuration, setHostedDuration] = useState('');
  const [instructions, setInstructions] = useState('');

  // License key import state
  const [licenseDuration, setLicenseDuration] = useState('');
  const [rawKeysInput, setRawKeysInput] = useState('');

  const [assetToDelete, setAssetToDelete] = useState(null);

  const { data: productsRes } = useQuery({
    queryKey: ['adminProducts'],
    queryFn: async () => await getAllProducts(1, 100),
  });
  const products = productsRes?.data || [];

  const activeProductId = selectedProductId || products[0]?._id || '';

  const {
    data: assetsRes,
    isLoading: assetsLoading,
    refetch: refetchAssets,
  } = useQuery({
    queryKey: ['adminProductAssets', activeProductId],
    queryFn: async () => await getProductAssets(activeProductId),
    enabled: Boolean(activeProductId),
  });

  const {
    data: keysRes,
    isLoading: keysLoading,
    refetch: refetchKeys,
  } = useQuery({
    queryKey: ['adminLicenseKeys', activeProductId],
    queryFn: async () => await getLicenseKeyInventory(activeProductId),
    enabled: Boolean(activeProductId),
  });

  const assets = assetsRes?.data || [];
  const licenseKeys = keysRes?.data?.keys || keysRes?.data || [];
  const keySummary = keysRes?.data?.summary || {};

  const handleProductSelect = (id) => {
    setSelectedProductId(id);
    if (id) setSearchParams({ productId: id });
  };

  const handleR2AssetUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeProductId) return;
    e.target.value = '';
    setUploadingFile(true);
    try {
      await uploadDigitalAssetFile(file, {
        productId: activeProductId,
        ...(fileDuration ? { purchaseOptionDuration: fileDuration } : {}),
        ...(fileVersion ? { version: fileVersion } : {}),
      });
      toast.success('Digital asset uploaded securely to Cloudflare R2');
      queryClient.invalidateQueries({ queryKey: ['adminProductAssets', activeProductId] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Upload failed');
    } finally {
      setUploadingFile(false);
    }
  };

  const hostedMutation = useMutation({
    mutationFn: async (payload) => await createHostedOrExternalAsset(payload),
    onSuccess: () => {
      toast.success('Hosted access asset registered');
      setExternalUrl('');
      setInstructions('');
      queryClient.invalidateQueries({ queryKey: ['adminProductAssets', activeProductId] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to register hosted link');
    },
  });

  const importKeysMutation = useMutation({
    mutationFn: async (payload) => await importLicenseKeys(payload),
    onSuccess: (res) => {
      toast.success(res?.message || 'License keys imported');
      setRawKeysInput('');
      queryClient.invalidateQueries({ queryKey: ['adminLicenseKeys', activeProductId] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to import license keys');
    },
  });

  const toggleAssetMutation = useMutation({
    mutationFn: async (id) => await toggleDigitalAsset(id),
    onSuccess: () => {
      toast.success('Asset status toggled');
      queryClient.invalidateQueries({ queryKey: ['adminProductAssets', activeProductId] });
    },
  });

  const deleteAssetMutation = useMutation({
    mutationFn: async (id) => await deleteDigitalAsset(id),
    onSuccess: () => {
      toast.success('Asset removed');
      setAssetToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['adminProductAssets', activeProductId] });
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'Failed to delete asset');
    },
  });

  const handleHostedSubmit = (e) => {
    e.preventDefault();
    if (!activeProductId) return toast.error('Select a product first');
    if (!externalUrl.trim()) return toast.error('HTTPS URL is required');
    hostedMutation.mutate({
      productId: activeProductId,
      assetType: hostedType,
      externalUrl: externalUrl.trim(),
      accessInstructions: instructions.trim(),
      ...(hostedDuration ? { purchaseOptionDuration: hostedDuration } : {}),
      isActive: true,
    });
  };

  const handleImportKeys = (e) => {
    e.preventDefault();
    if (!activeProductId) return toast.error('Select a product first');
    const parsedKeys = rawKeysInput
      .split(/[\n,]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (parsedKeys.length === 0) {
      return toast.error('Paste at least one license key.');
    }

    importKeysMutation.mutate({
      productId: activeProductId,
      ...(licenseDuration ? { purchaseOptionDuration: licenseDuration } : {}),
      keys: parsedKeys,
    });
  };

  const assetColumns = [
    {
      key: 'name',
      label: 'Asset / Resource',
      render: (row) => (
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#F4F4F5] truncate max-w-[260px]">
            {row.originalFilename || row.externalUrl || row.objectKey || 'Asset'}
          </p>
          <p className="text-xs font-mono text-[#71717A]">
            {row.assetType}
            {row.purchaseOptionDuration ? ` · ${row.purchaseOptionDuration}` : ' · All durations'}
            {row.version ? ` · v${row.version}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'provider',
      label: 'Storage',
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {row.storageProvider || (row.assetType === 'file' ? 'r2' : 'external')}
        </Badge>
      ),
    },
    {
      key: 'status',
      label: 'Active',
      render: (row) => (
        <button
          type="button"
          onClick={() => toggleAssetMutation.mutate(row._id)}
          className="text-xs font-medium"
        >
          <Badge variant={row.isActive !== false ? 'success' : 'danger'}>
            {row.isActive !== false ? 'Active' : 'Disabled'}
          </Badge>
        </button>
      ),
    },
    {
      key: 'actions',
      label: 'Remove',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setAssetToDelete(row)}
          className="p-2 rounded-lg text-[#A1A1AA] hover:text-[#EF4444] hover:bg-[#EF4444]/10 transition-colors"
          aria-label="Delete asset"
        >
          <HiOutlineTrash className="w-4 h-4" />
        </button>
      ),
    },
  ];

  const keyColumns = [
    {
      key: 'masked',
      label: 'Masked Key',
      render: (row) => (
        <code className="text-xs font-mono font-semibold text-[#F4F4F5]">
          ****-****-{row.keyLast4 || 'XXXX'}
        </code>
      ),
    },
    {
      key: 'duration',
      label: 'Target Option',
      render: (row) => (
        <span className="text-xs font-mono text-[#A1A1AA]">
          {row.purchaseOptionDuration || 'All options'}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Allocation Status',
      render: (row) => (
        <Badge
          variant={
            row.status === 'available'
              ? 'success'
              : row.status === 'assigned'
              ? 'info'
              : row.status === 'revoked'
              ? 'danger'
              : 'warning'
          }
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'order',
      label: 'Assigned Order',
      render: (row) => (
        <span className="text-xs font-mono text-[#71717A]">
          {row.assignedOrder ? `#${String(row.assignedOrder).slice(-8).toUpperCase()}` : 'Unassigned'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#00C853] mb-1">
            Fulfilment Inventory
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
            Digital Inventory
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Manage Cloudflare R2 private files, encrypted license pools, and hosted delivery URLs per product.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            refetchAssets();
            refetchKeys();
          }}
        >
          <HiOutlineRefresh className="w-4 h-4" /> Refresh Inventory
        </Button>
      </div>

      {/* Product Selector */}
      <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5">
        <Select
          label="Select Product to Manage"
          value={activeProductId}
          onChange={(e) => handleProductSelect(e.target.value)}
        >
          {products.length === 0 ? (
            <option value="">No products created yet</option>
          ) : (
            products.map((p) => (
              <option key={p._id} value={p._id}>
                {p.title} ({p.status})
              </option>
            ))
          )}
        </Select>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border transition-colors ${
                active
                  ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
                  : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:text-[#F4F4F5]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'files' && (
        <div className="space-y-6">
          <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#F4F4F5]">
              Upload Private Digital Asset to Cloudflare R2
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <Select
                label="Target Duration (Optional)"
                value={fileDuration}
                onChange={(e) => setFileDuration(e.target.value)}
              >
                <option value="">Applies to all durations</option>
                <option value="1_week">1 Week only</option>
                <option value="1_month">1 Month only</option>
                <option value="lifetime">Lifetime only</option>
              </Select>
              <Input
                label="Version Tag"
                value={fileVersion}
                onChange={(e) => setFileVersion(e.target.value)}
                placeholder="1.0.0"
              />
              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleR2AssetUpload}
                  className="hidden"
                />
                <Button
                  type="button"
                  loading={uploadingFile}
                  disabled={!activeProductId}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full"
                >
                  <HiOutlineCloudUpload className="w-4 h-4" /> Choose &amp; Upload File
                </Button>
              </div>
            </div>
          </div>

          <DataTable
            columns={assetColumns}
            data={assets.filter((a) => a.assetType === 'file')}
            isLoading={assetsLoading}
            emptyIcon={HiOutlineCloudUpload}
            emptyTitle="No private files attached"
            emptyDescription="Upload a ZIP, PDF, installer, or archive to Cloudflare R2 for this product."
          />
        </div>
      )}

      {activeTab === 'licenses' && (
        <div className="space-y-6">
          <form
            onSubmit={handleImportKeys}
            className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#F4F4F5]">
                Import Encrypted License Keys
              </h2>
              {keySummary.available !== undefined && (
                <div className="flex items-center gap-2 text-xs font-mono">
                  <Badge variant="success">{keySummary.available || 0} Available</Badge>
                  <Badge variant="info">{keySummary.assigned || 0} Assigned</Badge>
                </div>
              )}
            </div>

            <Select
              label="Target Duration (Optional)"
              value={licenseDuration}
              onChange={(e) => setLicenseDuration(e.target.value)}
            >
              <option value="">All license durations</option>
              <option value="1_week">1 Week</option>
              <option value="1_month">1 Month</option>
              <option value="lifetime">Lifetime</option>
            </Select>

            <Textarea
              label="License Keys (one per line or comma separated — encrypted AES-256-GCM before storage)"
              rows={4}
              value={rawKeysInput}
              onChange={(e) => setRawKeysInput(e.target.value)}
              placeholder={"SK-PRO-XXXX-1111\nSK-PRO-XXXX-2222"}
            />

            <div className="flex justify-end">
              <Button type="submit" loading={importKeysMutation.isPending} disabled={!activeProductId}>
                Import License Keys
              </Button>
            </div>
          </form>

          <DataTable
            columns={keyColumns}
            data={Array.isArray(licenseKeys) ? licenseKeys : []}
            isLoading={keysLoading}
            emptyIcon={HiOutlineKey}
            emptyTitle="No license keys imported"
            emptyDescription="Imported keys remain encrypted and display only last 4 characters here."
          />
        </div>
      )}

      {activeTab === 'hosted' && (
        <div className="space-y-6">
          <form
            onSubmit={handleHostedSubmit}
            className="bg-[#16161A] border border-white/[0.08] rounded-xl p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-[#F4F4F5]">
              Attach Hosted Link / External Access
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Select
                label="Asset Type"
                value={hostedType}
                onChange={(e) => setHostedType(e.target.value)}
              >
                <option value="hosted_link">Hosted Link</option>
                <option value="external_access">External Access</option>
              </Select>
              <Select
                label="Target Duration (Optional)"
                value={hostedDuration}
                onChange={(e) => setHostedDuration(e.target.value)}
              >
                <option value="">All durations</option>
                <option value="1_week">1 Week</option>
                <option value="1_month">1 Month</option>
                <option value="lifetime">Lifetime</option>
              </Select>
              <Input
                type="url"
                label="Destination URL (HTTPS)"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://portal.streamkart.in/..."
                required
              />
            </div>

            <Textarea
              label="Access Instructions (Shown only to active buyers)"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Optional workspace steps or portal guidance..."
            />

            <div className="flex justify-end">
              <Button type="submit" loading={hostedMutation.isPending} disabled={!activeProductId}>
                Save Hosted Resource
              </Button>
            </div>
          </form>

          <DataTable
            columns={assetColumns}
            data={assets.filter((a) => a.assetType !== 'file')}
            isLoading={assetsLoading}
            emptyIcon={HiOutlineLink}
            emptyTitle="No hosted links configured"
            emptyDescription="Register HTTPS portal URLs or shared resource destinations."
          />
        </div>
      )}

      <ConfirmDialog
        isOpen={!!assetToDelete}
        onClose={() => setAssetToDelete(null)}
        onConfirm={() => deleteAssetMutation.mutate(assetToDelete._id)}
        title="Delete Digital Asset"
        description="Remove this asset record? Existing R2 objects should be verified before cleanup."
        confirmLabel="Delete Asset"
        loading={deleteAssetMutation.isPending}
      />
    </div>
  );
};

export default AdminInventory;
