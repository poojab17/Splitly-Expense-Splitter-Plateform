import { apiRequest } from './api.js';

const RAZORPAY_SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptPromise = null;

export const loadRazorpayScript = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout is only available in the browser.'));
  }
  if (window.Razorpay) {
    return Promise.resolve(true);
  }
  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => {
        scriptPromise = null;
        reject(new Error('Failed to load Razorpay Checkout script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Failed to load Razorpay Checkout script.'));
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
};

export const getRazorpayStatus = () => apiRequest('/payments/razorpay/status');

export const createRazorpayTestOrder = ({ groupId, toUser, amount } = {}) =>
  apiRequest('/payments/razorpay/orders', {
    method: 'POST',
    body: {
      groupId,
      toUser,
      ...(amount !== undefined ? { amount } : {}),
    },
  });

export const verifyRazorpayTestPayment = ({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}) =>
  apiRequest('/payments/razorpay/verify', {
    method: 'POST',
    body: {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    },
  });

export const cancelRazorpayTestOrder = (orderId) =>
  apiRequest(`/payments/razorpay/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: 'POST',
  });
