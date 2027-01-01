import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from './api';

// Public Services Catalogue
export const getPublicServiceCategories = () => apiGet('/services/categories');

export const getPublicServices = (params = {}) => {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.category) sp.set('category', String(params.category));
  if (params.featured !== undefined) sp.set('featured', String(params.featured));
  if (params.search) sp.set('search', String(params.search));
  const qs = sp.toString();
  return apiGet(`/services${qs ? `?${qs}` : ''}`);
};

export const getPublicServiceDetail = (idOrSlug) =>
  apiGet(`/services/${encodeURIComponent(idOrSlug)}`);

// Customer Service Enquiries
export const createServiceEnquiry = (payload) => apiPost('/service-enquiries', payload);

export const getMyServiceEnquiries = (params = {}) => {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.status && params.status !== 'all') sp.set('status', String(params.status));
  const qs = sp.toString();
  return apiGet(`/service-enquiries/me${qs ? `?${qs}` : ''}`);
};

export const getMyServiceEnquiryDetail = (id) => apiGet(`/service-enquiries/${id}`);

export const uploadEnquiryAttachment = (enquiryId, file) => {
  const formData = new FormData();
  formData.append('file', file);
  return apiPost(`/service-enquiries/${enquiryId}/attachments`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const getEnquiryAttachmentDownloadUrl = (enquiryId, attachmentId) =>
  apiGet(`/service-enquiries/${enquiryId}/attachments/${attachmentId}/download`);

// Admin — Categories
export const getAdminServiceCategories = () => apiGet('/admin/services/categories');
export const createAdminServiceCategory = (payload) =>
  apiPost('/admin/services/categories', payload);
export const updateAdminServiceCategory = (id, payload) =>
  apiPut(`/admin/services/categories/${id}`, payload);
export const deleteAdminServiceCategory = (id, reassignTo = '') =>
  apiDelete(
    `/admin/services/categories/${id}${
      reassignTo ? `?reassignTo=${encodeURIComponent(reassignTo)}` : ''
    }`
  );

// Admin — Services Catalogue
export const getAdminServices = (params = {}) => {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.category) sp.set('category', String(params.category));
  if (params.isActive !== undefined && params.isActive !== 'all') {
    sp.set('isActive', String(params.isActive));
  }
  if (params.search) sp.set('search', String(params.search));
  const qs = sp.toString();
  return apiGet(`/admin/services${qs ? `?${qs}` : ''}`);
};

export const createAdminService = (payload) => apiPost('/admin/services', payload);
export const updateAdminService = (id, payload) => apiPut(`/admin/services/${id}`, payload);
export const updateAdminServiceStatus = (id, isActive) =>
  apiPatch(`/admin/services/${id}/status`, { isActive });
export const deleteAdminService = (id) => apiDelete(`/admin/services/${id}`);

export const uploadServiceCoverImage = (file, entityId = 'catalog') => {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('category', 'service_image');
  if (entityId) formData.append('entityId', entityId);
  return apiPost('/storage/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

// Admin — Enquiries Triage
export const getAdminServiceEnquiries = (params = {}) => {
  const sp = new URLSearchParams();
  if (params.page) sp.set('page', String(params.page));
  if (params.limit) sp.set('limit', String(params.limit));
  if (params.status && params.status !== 'all') sp.set('status', String(params.status));
  if (params.serviceId) sp.set('serviceId', String(params.serviceId));
  if (params.search) sp.set('search', String(params.search));
  const qs = sp.toString();
  return apiGet(`/admin/services/enquiries${qs ? `?${qs}` : ''}`);
};

export const getAdminServiceEnquiryDetail = (id) =>
  apiGet(`/admin/services/enquiries/${id}`);

export const updateAdminServiceEnquiryStatus = (id, payload) =>
  apiPatch(`/admin/services/enquiries/${id}/status`, payload);
