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

export const fetchExpenses = (filters = {}) =>
  apiRequest(`/expenses${buildQueryString(filters)}`);

export const fetchExpensesByGroup = (groupId, filters = {}) =>
  apiRequest(`/expenses/${groupId}${buildQueryString(filters)}`);

export const fetchExpenseById = (expenseId) => apiRequest(`/expenses/${expenseId}`);

export const createExpense = (payload) =>
  apiRequest('/expenses', {
    method: 'POST',
    body: payload,
  });

export const updateExpense = (expenseId, payload) =>
  apiRequest(`/expenses/${expenseId}`, {
    method: 'PUT',
    body: payload,
  });

export const deleteExpense = (expenseId) =>
  apiRequest(`/expenses/${expenseId}`, {
    method: 'DELETE',
  });
