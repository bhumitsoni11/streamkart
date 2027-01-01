import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api';

// Dashboard & Users
export const getDashboardStats = () => apiGet('/admin/stats');
export const getUsers = (page = 1, limit = 50, params = '') =>
  apiGet(`/admin/users?page=${page}&limit=${limit}${params ? `&${params}` : ''}`);
export const updateUserRole = (id, role) => apiPut(`/admin/users/${id}/role`, { role });
export const deleteUser = (id) => apiDelete(`/admin/users/${id}`);

// D2C Products (Admin)
export const getAllProducts = (page = 1, limit = 100) =>
  apiGet(`/admin/products?page=${page}&limit=${limit}`);
export const createAdminProduct = (payload) => apiPost('/products', payload);
export const updateAdminProduct = (id, payload) => apiPut(`/products/${id}`, payload);
export const updateProductStatus = (id, status) =>
  apiPut(`/admin/products/${id}/status`, { status });
export const deleteProductAdmin = (id) => apiDelete(`/admin/products/${id}`);

// Categories Overview via Public Stats
export const getPublicCategoryStats = () => apiGet('/public/stats');

// Cloudflare R2 Media Upload (product_image | bundle_image | profile_avatar)
export const uploadAdminMedia = (file, category = 'product_image', entityId = '') => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', category);
  if (entityId) formData.append('entityId', entityId);
  return apiPost('/storage/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// Digital Assets & Hosted Links
export const getProductAssets = (productId) => apiGet(`/assets/product/${productId}`);
export const uploadDigitalAssetFile = (file, { productId, bundleId, purchaseOptionDuration, version } = {}) => {
  const formData = new FormData();
  formData.append('file', file);
  if (productId) formData.append('productId', productId);
  if (bundleId) formData.append('bundleId', bundleId);
  if (purchaseOptionDuration) formData.append('purchaseOptionDuration', purchaseOptionDuration);
  if (version) formData.append('version', version);
  return apiPost('/assets/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};
export const createHostedOrExternalAsset = (payload) => apiPost('/assets', payload);
export const toggleDigitalAsset = (id) => apiPatch(`/assets/${id}/toggle`);
export const deleteDigitalAsset = (id) => apiDelete(`/assets/${id}`);

// License Key Inventory
export const getLicenseKeyInventory = (productId) => apiGet(`/license-keys/product/${productId}`);
export const importLicenseKeys = (payload) => apiPost('/license-keys', payload);

// D2C Bundles
export const getAdminBundles = () => apiGet('/bundles/admin');
export const createAdminBundle = (payload) => apiPost('/bundles', payload);
export const updateAdminBundle = (id, payload) => apiPut(`/bundles/${id}`, payload);
export const deleteAdminBundle = (id) => apiDelete(`/bundles/${id}`);

// Orders, Entitlements & Razorpay Refunds
export const getAllOrders = (page = 1, limit = 100) =>
  apiGet(`/admin/orders?page=${page}&limit=${limit}`);
export const getOrderPaymentInspection = (orderId) =>
  apiGet(`/payments/razorpay/orders/${orderId}`);
export const initiateRazorpayRefund = (payload) =>
  apiPost('/payments/razorpay/refund', payload);
export const retryOrderEntitlements = (orderId) =>
  apiPost(`/entitlements/orders/${orderId}/retry`);

// Coupons & Discounts
export const getAdminCoupons = () => apiGet('/coupons');
export const createAdminCoupon = (payload) => apiPost('/coupons', payload);
export const toggleAdminCoupon = (id) => apiPatch(`/coupons/${id}/toggle`);
export const deleteAdminCoupon = (id) => apiDelete(`/coupons/${id}`);

// Store Payment Configuration (read-only)
export const getStorePaymentSettings = () => apiGet('/payments/settings');

// Legacy exports kept only for non-breaking compatibility with historical scripts/imports
export const verifySeller = (id) => apiPatch(`/admin/sellers/${id}/verify`);
export const unverifySeller = (id) => apiPatch(`/admin/sellers/${id}/unverify`);
export const getApplications = (page = 1, limit = 20) =>
  apiGet(`/admin/applications?page=${page}&limit=${limit}`);
export const updateApplicationStatus = (id, status) =>
  apiPut(`/admin/applications/${id}/status`, { status });
