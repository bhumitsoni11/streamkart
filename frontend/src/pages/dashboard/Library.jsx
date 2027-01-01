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

const STATUS_STYLES = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  expired: 'bg-amber-50 text-amber-700 border-amber-200',
  pending: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  revoked: 'bg-rose-50 text-rose-700 border-rose-200',
  refunded: 'bg-slate-100 text-slate-700 border-slate-300',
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-extrabold text-[#0F172A] tracking-tight">
            Digital Library
          </h1>
          <p className="text-[#64748B] text-[14px] mt-1">
            Access your purchased digital files, license keys, and hosted resources.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#E2E8F0] text-[#334155] text-xs font-bold hover:border-[#CBD5E1] transition-colors self-start"
        >
          <HiRefresh className="w-4 h-4" /> Refresh Access
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter.id;
          return (
            <button
              key={filter.id}
              type="button"
              onClick={() => setStatusFilter(filter.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1]'
              }`}
            >
              {filter.label}
            </button>
          );
        })}
      </div>

      {/* Loading State */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((skeleton) => (
            <div
              key={skeleton}
              className="bg-white border border-[#E2E8F0] rounded-[20px] p-6 animate-pulse space-y-4"
            >
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-slate-100 rounded w-2/3" />
                  <div className="h-3 bg-slate-100 rounded w-1/3" />
                </div>
              </div>
              <div className="h-10 bg-slate-100 rounded-xl w-full" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="bg-rose-50 border border-rose-200 rounded-[20px] p-8 text-center space-y-4">
          <HiExclamationCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <div>
            <h2 className="text-lg font-bold text-rose-900">Unable to load your purchases</h2>
            <p className="text-sm text-rose-700 mt-1">
              {error?.response?.data?.message || 'Please check your connection and retry.'}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => refetch()}>
            Try Again
          </Button>
        </div>
      ) : entitlements.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-[24px] p-12 text-center">
          <div className="h-16 w-16 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl flex items-center justify-center mx-auto mb-4 text-[#64748B]">
            <HiCollection className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-[#0F172A] mb-2">
            No {statusFilter === 'all' ? 'digital products' : `${statusFilter} items`} found
          </h2>
          <p className="text-sm text-[#64748B] max-w-md mx-auto mb-6">
            Purchased files, software licenses, and hosted access links appear here automatically once your payment is verified.
          </p>
          <Link to="/products">
            <Button size="md">Browse Digital Catalog</Button>
          </Link>
        </div>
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
                className="bg-white border border-[#E2E8F0] rounded-[20px] p-6 flex flex-col justify-between gap-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
              >
                <div className="space-y-4">
                  {/* Product Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-14 w-14 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center overflow-hidden flex-shrink-0">
                        {imageSrc ? (
                          <img
                            src={imageSrc}
                            alt={product.title || 'Digital Product'}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-lg font-extrabold text-[#5B4BFF]">
                            {product.title?.[0] || 'D'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-[#0F172A] truncate">
                          {product.title || 'Digital Product'}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <span className="text-[11px] font-semibold text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md">
                            {DELIVERY_LABELS[item.deliveryType] || item.deliveryType}
                          </span>
                          <span className="text-[11px] font-semibold text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] px-2 py-0.5 rounded-md">
                            {DURATION_LABELS[item.purchaseOption] || item.purchaseOption}
                          </span>
                          {item.bundle?.title && (
                            <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md">
                              Bundle: {item.bundle.title}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border flex-shrink-0 ${
                        STATUS_STYLES[effectiveStatus] || STATUS_STYLES.pending
                      }`}
                    >
                      {effectiveStatus}
                    </span>
                  </div>

                  {/* Metadata Grid */}
                  <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs tabular-nums">
                    <div>
                      <span className="text-[#64748B] block">Order Ref</span>
                      {orderIdStr ? (
                        <Link
                          to={`/dashboard/orders/${orderIdStr}`}
                          className="font-mono font-bold text-[#5B4BFF] hover:underline"
                        >
                          #{String(orderIdStr).slice(-8).toUpperCase()}
                        </Link>
                      ) : (
                        <span className="font-mono font-bold text-[#0F172A]">—</span>
                      )}
                    </div>
                    <div>
                      <span className="text-[#64748B] block">Purchased</span>
                      <span className="font-semibold text-[#0F172A]">
                        {dayjs.utc(item.startsAt || item.createdAt).format('MMM DD, YYYY')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block">Access Expiry</span>
                      <span className="font-semibold text-[#0F172A]">
                        {item.isLifetime || !item.expiresAt
                          ? 'No Expiration (Lifetime)'
                          : `${dayjs.utc(item.expiresAt).format('MMM DD, YYYY HH:mm')} UTC`}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#64748B] block">Usage</span>
                      <span className="font-semibold text-[#0F172A]">
                        {item.deliveryType === 'file'
                          ? `${item.downloadsUsed || 0}${
                              item.maxDownloads ? ` / ${item.maxDownloads}` : ''
                            } downloads`
                          : item.licenseSummary
                          ? `Key ${item.licenseSummary.keyLast4}`
                          : 'Verified Access'}
                      </span>
                    </div>
                  </div>

                  {/* Non-Active State Callout */}
                  {!isActive && (
                    <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2">
                      {effectiveStatus === 'expired' ? (
                        <HiClock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                      ) : (
                        <HiLockClosed className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                      )}
                      <span>
                        {effectiveStatus === 'expired'
                          ? 'Your time-limited access window has expired. Purchase a new pass to regain access.'
                          : effectiveStatus === 'refunded'
                          ? 'Access has been permanently deactivated following an order refund.'
                          : effectiveStatus === 'revoked'
                          ? 'This entitlement has been revoked by administration.'
                          : item.fulfilmentError ||
                            'Fulfilment is pending verification or inventory restock.'}
                      </span>
                    </div>
                  )}

                  {/* Revealed License Key Display */}
                  {isActive && revealedKeyInfo && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                        <HiCheckCircle className="w-4 h-4 text-emerald-600" /> Assigned License Key
                      </span>
                      <div className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2">
                        <code className="text-xs font-mono font-bold text-[#0F172A] break-all">
                          {revealedKeyInfo.licenseKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(revealedKeyInfo.licenseKey);
                            toast.success('Copied license key');
                          }}
                          className="text-xs font-bold text-emerald-700 hover:underline flex-shrink-0"
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Hosted Instructions */}
                  {isActive && hostedInfo && (
                    <div className="p-3.5 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] space-y-1 text-xs text-[#312E81]">
                      <p className="font-bold">Hosted Access Ready</p>
                      {hostedInfo.instructions && <p>{hostedInfo.instructions}</p>}
                    </div>
                  )}
                </div>

                {/* Delivery Action Controls */}
                <div className="pt-3 border-t border-[#F1F5F9] flex flex-wrap gap-2">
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
                            className="flex items-center gap-1.5"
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
                          className="flex items-center gap-1.5"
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
                      className="flex items-center gap-1.5"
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
                      className="flex items-center gap-1.5"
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
