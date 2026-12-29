import { apiRequest } from './api.js';

const buildQueryString = (filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      params.set(key, String(value));
    }
  });
  const qs = params.toString();
  return qs ? `?${qs}` : '';
};

export const fetchAnalytics = (filters = {}) =>
  apiRequest(`/analytics${buildQueryString(filters)}`);
