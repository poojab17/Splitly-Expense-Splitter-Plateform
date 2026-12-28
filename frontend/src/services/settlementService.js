import { apiRequest } from './api.js';

export const fetchGroupBalances = (groupId) =>
  apiRequest(`/settlements/${groupId}/balances`);

export const fetchGroupSettlements = (groupId) =>
  apiRequest(`/settlements/${groupId}`);

export const recordSettlement = (payload) =>
  apiRequest('/settlements', {
    method: 'POST',
    body: payload,
  });
