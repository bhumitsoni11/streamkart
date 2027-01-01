import { apiGet } from './api';

export const getMyEntitlements = (params = {}) => {
  const search = new URLSearchParams();
  if (params.status && params.status !== 'all') search.set('status', params.status);
  if (params.deliveryType) search.set('deliveryType', params.deliveryType);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  const qs = search.toString();
  return apiGet(`/entitlements/me${qs ? `?${qs}` : ''}`);
};

export const getEntitlementDownloadUrl = (entitlementId, assetId = '') =>
  apiGet(
    assetId
      ? `/entitlements/${entitlementId}/download/${assetId}`
      : `/entitlements/${entitlementId}/download`
  );

export const revealEntitlementLicenseKey = (entitlementId) =>
  apiGet(`/entitlements/${entitlementId}/license`);

export const getEntitlementHostedLink = (entitlementId, assetId = '') =>
  apiGet(
    `/entitlements/${entitlementId}/hosted-link${
      assetId ? `?assetId=${encodeURIComponent(assetId)}` : ''
    }`
  );
