import { apiGet } from './api';

export const getPublicStats = () => apiGet('/api/public/stats');
