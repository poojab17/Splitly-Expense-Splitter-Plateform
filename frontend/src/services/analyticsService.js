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

export const fetchSpendingInsights = (period = 'month') =>
  apiRequest(`/analytics/spending-insights${buildQueryString({ period })}`);

export const fetchBudgets = () => apiRequest('/budgets');

export const fetchBudgetSummary = () => apiRequest('/budgets/summary');

export const saveBudget = ({ category = 'overall', monthlyLimit }) =>
  apiRequest('/budgets', {
    method: 'POST',
    body: { category, monthlyLimit },
  });

export const deleteBudget = (budgetId) =>
  apiRequest(`/budgets/${budgetId}`, {
    method: 'DELETE',
  });
