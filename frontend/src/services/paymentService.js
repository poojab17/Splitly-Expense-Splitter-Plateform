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

export const openRazorpayTestCheckout = async ({
  groupId,
  toUser,
  receiverName = 'Member',
  groupName = 'group',
  onSuccess,
  onPending,
  onCancel,
  onError,
}) => {
  if (!groupId) {
    throw new Error('Missing group ID for payment.');
  }

  await loadRazorpayScript();

  // Server calculates authoritative amount in paise from real balance ledger
  const orderRes = await createRazorpayTestOrder({ groupId, toUser });
  const order = orderRes?.data;

  if (!order?.keyId || !order?.orderId || !order?.keyId.startsWith('rzp_test_')) {
    throw new Error('Razorpay test mode is not properly configured on the server.');
  }

  const rzp = new window.Razorpay({
    key: order.keyId,
    amount: order.amount,
    currency: order.currency || 'INR',
    name: 'Splitly (Test Mode)',
    description: `Test settlement to ${order.receiverName || receiverName} in ${order.groupName || groupName}`,
    order_id: order.orderId,
    theme: { color: '#2b2b34' },
    handler: async (response) => {
      try {
        const verifyRes = await verifyRazorpayTestPayment(response);
        if (verifyRes?.data?.settled) {
          await onSuccess?.(verifyRes, order);
        } else {
          onPending?.(verifyRes, order);
        }
      } catch (err) {
        onError?.(
          err.message || 'Could not verify test payment. Your balance has not changed.'
        );
      }
    },
    modal: {
      ondismiss: async () => {
        try {
          await cancelRazorpayTestOrder(order.orderId);
        } catch {
          // Non-fatal; balance is unchanged either way.
        }
        onCancel?.(order);
      },
    },
  });

  rzp.on('payment.failed', (resp) => {
    const desc = resp?.error?.description || 'Test payment failed.';
    onError?.(`${desc} Your balance has not changed.`);
  });

  rzp.open();
  return order;
};
