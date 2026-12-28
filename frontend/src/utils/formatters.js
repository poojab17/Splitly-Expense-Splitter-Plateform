export const getFirstName = (fullName) => {
  if (!fullName || typeof fullName !== 'string') {
    return 'friend';
  }
  const trimmed = fullName.trim();
  return trimmed.split(/\s+/)[0] || 'friend';
};

export const getInitials = (fullName) => {
  if (!fullName || typeof fullName !== 'string') {
    return 'S';
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const formatCurrency = (amount, currency = 'USD') => {
  const numeric = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);
};

export const formatPaise = (paise) => {
  const numeric = typeof paise === 'number' && Number.isFinite(paise) ? paise : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric / 100);
};

export const rupeesToPaise = (rawValue) => {
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  const paise = Math.round(numeric * 100);
  return Number.isInteger(paise) && paise > 0 ? paise : null;
};

export const paiseToRupeesInput = (paise) => {
  if (typeof paise !== 'number' || !Number.isFinite(paise)) return '';
  return (paise / 100).toFixed(2).replace(/\.00$/, '');
};

export const toDateInputValue = (value) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};
