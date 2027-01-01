import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import toast from 'react-hot-toast';
import {
  HiCheckCircle,
  HiClock,
  HiCollection,
  HiDocumentDownload,
  HiExclamationCircle,
  HiExternalLink,
  HiKey,
  HiLockClosed,
  HiRefresh,
} from 'react-icons/hi';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { SkeletonBlock } from '../../components/ui/Skeleton';
import { MaskedReveal } from '../../components/motion/KineticMotion';
import {
  getEntitlementDownloadUrl,
  getEntitlementHostedLink,
  getMyEntitlements,
  revealEntitlementLicenseKey,
} from '../../services/entitlement.service';

dayjs.extend(utc);

const STATUS_FILTERS = [
  { id: 'all', label: 'All Purchases' },
  { id: 'active', label: 'Active' },
  { id: 'expired', label: 'Expired' },
  { id: 'pending', label: 'Pending' },
  { id: 'refunded', label: 'Refunded' },
  { id: 'revoked', label: 'Revoked' },
];

const DELIVERY_LABELS = {
  file: 'Digital File',
  license: 'License Key',
  hosted_link: 'Hosted Link',
  external_access: 'External Access',
};

const DURATION_LABELS = {
  '1_week': '1 Week Access',
  '1_month': '1 Month Access',
  lifetime: 'Lifetime Access',
};

const STATUS_VARIANTS = {
  active: 'success',
  expired: 'warning',
  pending: 'info',
  revoked: 'danger',
  refunded: 'neutral',
};

const Library = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [busyEntitlementId, setBusyEntitlementId] = useState(null);
  const [revealedKeys, setRevealedKeys] = useState({});
  const [hostedDetails, setHostedDetails] = useState({});

  const {
    data: response,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['myEntitlements', statusFilter],
    queryFn: async () => await getMyEntitlements({ status: statusFilter, limit: 50 }),
  });

  const entitlements = response?.data || [];

  const handleDownload = async (entitlement, assetId = '') => {
    try {
      setBusyEntitlementId(entitlement._id);
      const res = await getEntitlementDownloadUrl(entitlement._id, assetId);
      const { downloadUrl, filename } = res?.data || {};
      if (!downloadUrl) {
        throw new Error('Download URL was not generated.');
      }

      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      if (filename) anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      toast.success('Secure download link generated.');
      queryClient.invalidateQueries({ queryKey: ['myEntitlements'] });
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Unable to start download.');
    } finally {
      setBusyEntitlementId(null);
    }
  };

  const handleRevealKey = async (entitlement) => {
    if (revealedKeys[entitlement._id]) {
      navigator.clipboard?.writeText(revealedKeys[entitlement._id].licenseKey);
      toast.success('License key copied to clipboard.');
      return;
    }

    try {
      setBusyEntitlementId(entitlement._id);
      const res = await revealEntitlementLicenseKey(entitlement._id);
      if (!res?.data?.licenseKey) {
        throw new Error('License key unavailable.');
      }
      setRevealedKeys((prev) => ({
        ...prev,
        [entitlement._id]: res.data,
      }));
      toast.success('License key unlocked.');
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Unable to reveal license key.');
    } finally {
      setBusyEntitlementId(null);
    }
  };

  const handleHostedAccess = async (entitlement, assetId = '') => {
    try {
      setBusyEntitlementId(entitlement._id);
      const res = await getEntitlementHostedLink(entitlement._id, assetId);
      const { url, instructions } = res?.data || {};
      if (!url) {
        throw new Error('Hosted link is unavailable.');
      }
      setHostedDetails((prev) => ({
        ...prev,
        [entitlement._id]: { url, instructions },
      }));
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || 'Unable to open hosted link.');
    } finally {
      setBusyEntitlementId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#71717A] mb-1">
            Fulfilment Vault
          </p>
          <MaskedReveal>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#F4F4F5] tracking-tight">
              Digital Library
            </h1>
          </MaskedReveal>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Access your purchased digital files, encrypted license keys, and hosted access links.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => refetch()}
        >
          <HiRefresh className="w-4 h-4" /> Refresh Access
        </Button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => setStatusFilter(filter.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                active
                  ? 'bg-[#00C853] text-[#050A06] font-semibold border-[#00C853]'
                  : 'bg-[#16161A] text-[#A1A1AA] border-white/[0.08] hover:border-white/[0.16] hover:text-[#F4F4F5]'
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 space-y-4">
              <SkeletonBlock className="h-12 w-full" />
              <SkeletonBlock className="h-20 w-full" />
              <SkeletonBlock className="h-9 w-36" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-xl p-8 text-center space-y-4">
          <HiExclamationCircle className="w-8 h-8 text-[#EF4444] mx-auto" />
          <div>
            <h2 className="text-base font-semibold text-[#F4F4F5]">Unable to load your purchases</h2>
            <p className="text-xs text-[#FCA5A5] mt-1">
              {error?.response?.data?.message || 'Please check your connection and retry.'}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : entitlements.length === 0 ? (
        <EmptyState
          icon={HiCollection}
          title={`No ${statusFilter === 'all' ? 'digital products' : `${statusFilter} items`} found`}
          description="Purchased files, license keys, and hosted access links unlock automatically after Razorpay payment verification."
          action={
            <Link to="/products">
              <Button size="md">Browse Digital Catalog</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {entitlements.map((item) => {
            const effectiveStatus = item.effectiveStatus || item.status;
            const isActive = effectiveStatus === 'active';
            const product = item.product || {};
            const order = item.order || {};
            const orderIdStr = typeof order === 'object' ? order._id : order;
            const imageSrc = product.images?.[0] || product.logo || '';
            const revealedKeyInfo = revealedKeys[item._id];
            const hostedInfo = hostedDetails[item._id];
            const isBusy = busyEntitlementId === item._id;

            return (
              <div
                key={item._id}
                className="bg-[#16161A] border border-white/[0.08] rounded-xl p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  {/* Product Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-12 w-12 rounded-lg bg-[#0F0F12] border border-white/[0.08] flex items-center justify-center overflow-hidden flex-shrink-0">
                        {imageSrc ? (
                          <img
                            src={imageSrc}
                            alt={product.title || 'Digital Product'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-base font-bold font-mono text-[#00C853]">
                            {product.title?.[0] || 'D'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-[#F4F4F5] truncate">
                          {product.title || 'Digital Product'}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <Badge variant="neutral" size="sm">
                            {DELIVERY_LABELS[item.deliveryType] || item.deliveryType}
                          </Badge>
                          <Badge variant="neutral" size="sm">
                            {DURATION_LABELS[item.purchaseOption] || item.purchaseOption}
                          </Badge>
                          {item.bundle?.title && (
                            <Badge variant="purple" size="sm">Bundle: {item.bundle.title}</Badge>
                          )}
                        </div>
                      </div>
                    </div>

                    <Badge variant={STATUS_VARIANTS[effectiveStatus] || 'info'}>
                      {effectiveStatus}
                    </Badge>
                  </div>

                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[#0F0F12] border border-white/[0.06] text-xs tabular-nums">
                    <div>
                      <span className="text-[#71717A] block mb-0.5">Order Ref</span>
                      {orderIdStr ? (
                        <Link
                          to={`/dashboard/orders/${orderIdStr}`}
                          className="font-mono font-semibold text-[#4ADE80] hover:underline"
                        >
                          #{String(orderIdStr).slice(-8).toUpperCase()}
                        </Link>
                      ) : (
                        <span className="font-mono font-semibold text-[#F4F4F5]">—</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[#71717A] block mb-0.5">Purchased</span>
                      <span className="font-mono text-[#F4F4F5]">
                        {dayjs.utc(item.startsAt || item.createdAt).format('MMM DD, YYYY')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#71717A] block mb-0.5">Access Expiry</span>
                      <span className="font-mono text-[#F4F4F5]">
                        {item.isLifetime || !item.expiresAt
                          ? 'Lifetime (No Expiry)'
                          : `${dayjs.utc(item.expiresAt).format('MMM DD, YYYY HH:mm')} UTC`}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#71717A] block mb-0.5">Usage</span>
                      <span className="font-mono text-[#F4F4F5]">
                        {item.deliveryType === 'file'
                          ? `${item.downloadsUsed || 0}${
                              item.maxDownloads ? ` / ${item.maxDownloads}` : ''
                            } downloads`
                          : item.licenseSummary
                          ? `Key ****${item.licenseSummary.keyLast4}`
                          : 'Verified Access'}
                      </span>
                    </div>
                  </div>

                  {/* Non-Active State Callout */}
                  {!isActive && (
                    <div className="p-3 rounded-lg border border-[#F59E0B]/25 bg-[#F59E0B]/10 text-[#FCD34D] text-xs flex items-start gap-2">
                      {effectiveStatus === 'expired' ? (
                        <HiClock className="w-4 h-4 text-[#F59E0B] flex-shrink-0 mt-0.5" />
                      ) : (
                        <HiLockClosed className="w-4 h-4 text-[#EF4444] flex-shrink-0 mt-0.5" />
                      )}
                      <span>
                        {effectiveStatus === 'expired'
                          ? 'Your time-limited access window has expired. Purchase a new option to renew access.'
                          : effectiveStatus === 'refunded'
                          ? 'Access was permanently deactivated after an order refund.'
                          : effectiveStatus === 'revoked'
                          ? 'This entitlement has been revoked by administration.'
                          : item.fulfilmentError ||
                            'Fulfilment is awaiting payment verification or key restock.'}
                      </span>
                    </div>
                  )}

                  {/* Revealed License Key Display */}
                  {isActive && revealedKeyInfo && (
                    <div className="p-3.5 rounded-lg bg-[#10B981]/10 border border-[#10B981]/25 space-y-2">
                      <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#6EE7B7] flex items-center gap-1.5">
                        <HiCheckCircle className="w-4 h-4 text-[#10B981]" /> Assigned License Key
                      </span>
                      <div className="flex items-center justify-between gap-2 bg-[#0F0F12] border border-white/[0.1] rounded-lg px-3 py-2">
                        <code className="text-xs font-mono font-semibold text-[#F4F4F5] break-all">
                          {revealedKeyInfo.licenseKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(revealedKeyInfo.licenseKey);
                            toast.success('Copied license key');
                          }}
                          className="text-xs font-medium text-[#6EE7B7] hover:underline flex-shrink-0"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Hosted Instructions */}
                  {isActive && hostedInfo && (
                    <div className="p-3.5 rounded-lg bg-[#00C853]/10 border border-[#00C853]/25 space-y-1 text-xs text-[#86EFAC]">
                      <p className="font-semibold text-[#F4F4F5]">Hosted Access Opened</p>
                      {hostedInfo.instructions && <p>{hostedInfo.instructions}</p>}
                    </div>
                  )}
                </div>

                {/* Delivery Action Controls */}
                <div className="pt-3 border-t border-white/[0.06] flex flex-wrap gap-2">
                  {item.deliveryType === 'file' && (
                    <>
                      {Array.isArray(item.assets) && item.assets.length > 0 ? (
                        item.assets.map((asset) => (
                          <Button
                            key={asset._id}
                            size="sm"
                            disabled={!isActive || isBusy}
                            loading={isBusy}
                            onClick={() => handleDownload(item, asset._id)}
                          >
                            <HiDocumentDownload className="w-4 h-4" />
                            <span>{asset.originalFilename || 'Download File'}</span>
                          </Button>
                        ))
                      ) : (
                        <Button
                          size="sm"
                          disabled={!isActive || isBusy}
                          loading={isBusy}
                          onClick={() => handleDownload(item)}
                        >
                          <HiDocumentDownload className="w-4 h-4" />
                          <span>Download File</span>
                        </Button>
                      )}
                    </>
                  )}

                  {item.deliveryType === 'license' && (
                    <Button
                      size="sm"
                      disabled={!isActive || isBusy}
                      loading={isBusy}
                      onClick={() => handleRevealKey(item)}
                    >
                      <HiKey className="w-4 h-4" />
                      <span>
                        {revealedKeyInfo ? 'Copy License Key' : 'Reveal License Key'}
                      </span>
                    </Button>
                  )}

                  {(item.deliveryType === 'hosted_link' ||
                    item.deliveryType === 'external_access') && (
                    <Button
                      size="sm"
                      disabled={!isActive || isBusy}
                      loading={isBusy}
                      onClick={() => handleHostedAccess(item)}
                    >
                      <HiExternalLink className="w-4 h-4" />
                      <span>Open Hosted Access</span>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Library;
