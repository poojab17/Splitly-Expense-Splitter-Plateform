import { apiRequest } from './api.js';

export const fetchGroups = () => apiRequest('/groups');

export const fetchGroupById = (groupId) => apiRequest(`/groups/${groupId}`);

export const createGroup = (payload) =>
  apiRequest('/groups', {
    method: 'POST',
    body: payload,
  });

export const updateGroup = (groupId, payload) =>
  apiRequest(`/groups/${groupId}`, {
    method: 'PUT',
    body: payload,
  });

export const deleteGroup = (groupId) =>
  apiRequest(`/groups/${groupId}`, {
    method: 'DELETE',
  });

export const addGroupMember = (groupId, email) =>
  apiRequest(`/groups/${groupId}/members`, {
    method: 'POST',
    body: { email: email.trim().toLowerCase() },
  });

export const removeGroupMember = (groupId, userId) =>
  apiRequest(`/groups/${groupId}/members/${userId}`, {
    method: 'DELETE',
  });
