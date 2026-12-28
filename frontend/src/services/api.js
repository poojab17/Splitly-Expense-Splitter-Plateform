import { getStoredToken } from './tokenStorage.js';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

export const apiRequest = async (endpoint, options = {}) => {
  const { headers = {}, body, token, auth = true, ...rest } = options;
  const authToken = token ?? (auth ? getStoredToken() : null);

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const error = new Error(
      payload?.message || `Request failed with status ${response.status}.`
    );
    error.status = response.status;
    error.data = payload;
    throw error;
  }

  return payload;
};

export const getHealth = () => apiRequest('/health', { auth: false });
