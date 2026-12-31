import crypto from 'node:crypto';
import AppError from '../utils/AppError.js';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

const trimEnv = (val) => (typeof val === 'string' ? val.trim() : '');

/**
 * Returns Razorpay test-mode config. Never exposes secrets to the browser.
 */
export const getRazorpayTestConfig = ({
  keyId = process.env.RAZORPAY_KEY_ID,
  keySecret = process.env.RAZORPAY_KEY_SECRET,
} = {}) => {
  const cleanKeyId = trimEnv(keyId);
  const cleanKeySecret = trimEnv(keySecret);

  if (!cleanKeyId || !cleanKeySecret) {
    return {
      enabled: false,
      reason: 'Razorpay test keys are not configured on the server.',
      keyId: null,
      keySecret: null,
    };
  }

  if (!cleanKeyId.startsWith('rzp_test_')) {
    return {
      enabled: false,
      reason:
        'Razorpay demo refused to start: RAZORPAY_KEY_ID must begin with rzp_test_. Live keys are forbidden.',
      keyId: null,
      keySecret: null,
    };
  }

  return {
    enabled: true,
    reason: null,
    keyId: cleanKeyId,
    keySecret: cleanKeySecret,
  };
};

export const assertRazorpayTestConfig = (overrides = {}) => {
  const config = getRazorpayTestConfig(overrides);
  if (!config.enabled) {
    throw new AppError(config.reason || 'Razorpay test checkout is unavailable.', 503);
  }
  return config;
};

const safeEqualHex = (expectedHex, providedHex) => {
  if (typeof expectedHex !== 'string' || typeof providedHex !== 'string') {
    return false;
  }
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(providedHex.trim(), 'utf8');
  if (a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
};

/**
 * Verifies Razorpay Standard Checkout signature:
 * HMAC_SHA256(order_id + "|" + payment_id, key_secret)
 */
export const verifyCheckoutSignature = ({ orderId, paymentId, signature, secret }) => {
  if (!orderId || !paymentId || !signature || !secret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeEqualHex(expected, signature);
};

/**
 * Calculates authoritative maximum payable amount in integer paise
 * from the real group balance ledger.
 */
export const computeMaxPayablePaise = ({ balances = [], fromUserId, toUserId }) => {
  const fromEntry = balances.find((b) => b.userId === fromUserId);
  const toEntry = balances.find((b) => b.userId === toUserId);

  if (!fromEntry || !toEntry) {
    throw new AppError('Both users must be members of the group.', 400);
  }
  if (fromUserId === toUserId) {
    throw new AppError('You cannot pay a balance to yourself.', 400);
  }
  if (fromEntry.netBalance >= 0) {
    throw new AppError('You do not owe any money in this group.', 400);
  }
  if (toEntry.netBalance <= 0) {
    throw new AppError('The selected receiver is not owed any money in this group.', 400);
  }

  return Math.min(Math.abs(fromEntry.netBalance), toEntry.netBalance);
};

/**
 * Resolves the authoritative order amount in paise.
 * If client omits amount, defaults to maxPayablePaise.
 * If client supplies an optional partial amount, strictly validates it against maxPayablePaise.
 */
export const resolveOrderAmountPaise = ({ requestedAmount, maxPayablePaise }) => {
  if (!Number.isInteger(maxPayablePaise) || maxPayablePaise <= 0) {
    throw new AppError('There is no outstanding balance to pay.', 400);
  }

  if (requestedAmount === undefined || requestedAmount === null || requestedAmount === '') {
    return maxPayablePaise;
  }

  if (typeof requestedAmount === 'boolean') {
    throw new AppError('Payment amount must be a positive integer in paise.', 400);
  }
  if (typeof requestedAmount === 'string' && !/^\d+$/.test(requestedAmount.trim())) {
    throw new AppError('Payment amount must be a positive integer in paise.', 400);
  }

  const num = Number(requestedAmount);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
    throw new AppError('Payment amount must be a positive integer in paise.', 400);
  }

  if (num > maxPayablePaise) {
    throw new AppError(
      `Payment amount (${num} paise) exceeds the maximum payable balance (${maxPayablePaise} paise).`,
      400
    );
  }

  return num;
};

const getBasicAuthHeader = (keyId, keySecret) =>
  `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

export const createRazorpayOrder = async ({
  amountPaise,
  receipt,
  notes = {},
  keyId,
  keySecret,
  fetchImpl = globalThis.fetch,
}) => {
  const response = await fetchImpl(`${RAZORPAY_API_BASE}/orders`, {
    method: 'POST',
    headers: {
      Authorization: getBasicAuthHeader(keyId, keySecret),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt: String(receipt).slice(0, 40),
      notes,
    }),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id) {
    const desc = data?.error?.description || 'Could not create Razorpay test order.';
    throw new AppError(desc, 502);
  }

  return data;
};

export const fetchRazorpayPayment = async ({
  paymentId,
  keyId,
  keySecret,
  fetchImpl = globalThis.fetch,
}) => {
  const response = await fetchImpl(
    `${RAZORPAY_API_BASE}/payments/${encodeURIComponent(paymentId)}`,
    {
      method: 'GET',
      headers: {
        Authorization: getBasicAuthHeader(keyId, keySecret),
        Accept: 'application/json',
      },
    }
  );

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.id) {
    const desc = data?.error?.description || 'Could not verify payment status with Razorpay.';
    throw new AppError(desc, 502);
  }

  return data;
};
