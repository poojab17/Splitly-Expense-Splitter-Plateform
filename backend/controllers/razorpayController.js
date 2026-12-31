import Group from '../models/Group.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import PaymentOrder from '../models/PaymentOrder.js';
import AppError from '../utils/AppError.js';
import { sendResponse } from '../utils/response.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';
import { computeSettlementSummary } from '../utils/settlementCalculator.js';
import { isValidObjectId } from '../validators/groupValidators.js';
import {
  assertRazorpayTestConfig,
  computeMaxPayablePaise,
  createRazorpayOrder,
  fetchRazorpayPayment,
  getRazorpayTestConfig,
  resolveOrderAmountPaise,
  verifyCheckoutSignature,
} from '../services/razorpayService.js';

const USER_SAFE_PROJECTION = 'name email avatar';

const loadGroupAndSummary = async (groupId, session = null) => {
  const gQuery = Group.findById(groupId).populate('members', USER_SAFE_PROJECTION);
  const eQuery = Expense.find({ groupId }).lean();
  const sQuery = Settlement.find({ groupId })
    .populate('fromUser', USER_SAFE_PROJECTION)
    .populate('toUser', USER_SAFE_PROJECTION)
    .populate('recordedBy', USER_SAFE_PROJECTION)
    .sort({ settledAt: -1, createdAt: -1 });

  if (session) {
    gQuery.session(session);
    eQuery.session(session);
    sQuery.session(session);
  }

  const [group, expenses, settlements] = await Promise.all([gQuery, eQuery, sQuery]);
  if (!group) {
    throw new AppError('Group not found.', 404);
  }

  const summary = computeSettlementSummary({
    members: group.members,
    expenses,
    settlements,
  });

  return { group, settlements, summary };
};

/**
 * Idempotently records a captured Razorpay test payment as a Settlement.
 * Both /verify and /webhook call this helper, so a payment is NEVER recorded twice.
 */
export const recordCapturedTestSettlement = async ({
  razorpayOrderId,
  razorpayPaymentId,
  amountPaise,
  findOrder = (q) => PaymentOrder.findOne(q),
  findSettlementByPaymentId = (paymentId) => Settlement.findOne({ razorpayPaymentId: paymentId }),
  createSettlementDoc = (payload, opts) => Settlement.create([payload], opts),
  touchGroup = (groupId, opts) =>
    Group.findByIdAndUpdate(groupId, { $set: { updatedAt: new Date() } }, opts),
  useTransaction = true,
}) => {
  const execute = async (session) => {
    const opts = session ? { session } : {};

    const order = await findOrder({ razorpayOrderId });
    if (!order) {
      return { recorded: false, duplicate: false, reason: 'order_not_found' };
    }

    const existing = await findSettlementByPaymentId(razorpayPaymentId);
    if (existing) {
      if (!order.settlementId || order.status !== 'captured') {
        order.status = 'captured';
        order.razorpayPaymentId = razorpayPaymentId;
        order.settlementId = existing._id;
        await order.save(opts);
      }
      return {
        recorded: false,
        duplicate: true,
        order,
        settlement: existing,
      };
    }

    const verifiedAmount =
      typeof amountPaise === 'number' && Number.isInteger(amountPaise) && amountPaise > 0
        ? amountPaise
        : order.amountPaise;

    if (verifiedAmount !== order.amountPaise) {
      order.status = 'failed';
      order.failureReason = 'Captured amount did not match server order amount.';
      await order.save(opts);
      throw new AppError('Captured payment amount does not match the order amount.', 400);
    }

    let createdSettlement;
    try {
      const docs = await createSettlementDoc(
        {
          groupId: order.groupId,
          fromUser: order.fromUser,
          toUser: order.toUser,
          amount: order.amountPaise,
          notes: order.notes || 'Razorpay test payment',
          settledAt: new Date(),
          recordedBy: order.fromUser,
          idempotencyKey: `rzp_${razorpayPaymentId}`,
          paymentMethod: 'razorpay_test',
          isTestPayment: true,
          razorpayOrderId: order.razorpayOrderId,
          razorpayPaymentId,
        },
        opts
      );
      createdSettlement = docs[0];
    } catch (err) {
      // Concurrent webhook/verify race hit unique index on razorpayPaymentId
      if (err?.code === 11000) {
        const raced = await findSettlementByPaymentId(razorpayPaymentId);
        return {
          recorded: false,
          duplicate: true,
          order,
          settlement: raced,
        };
      }
      throw err;
    }

    order.status = 'captured';
    order.razorpayPaymentId = razorpayPaymentId;
    order.failureReason = null;
    order.settlementId = createdSettlement._id;
    await order.save(opts);

    await touchGroup(order.groupId, opts);

    return {
      recorded: true,
      duplicate: false,
      order,
      settlement: createdSettlement,
    };
  };

  if (useTransaction) {
    const { result } = await runWithOptionalTransaction(execute);
    return result;
  }
  return execute(null);
};

export const getRazorpayStatus = async (_req, res) => {
  const config = getRazorpayTestConfig();
  return sendResponse(res, 200, {
    success: true,
    message: config.enabled
      ? 'Razorpay test checkout is enabled.'
      : config.reason || 'Razorpay test checkout is unavailable.',
    data: {
      enabled: config.enabled,
      mode: 'test',
      keyId: config.enabled ? config.keyId : null,
    },
  });
};

export const createTestOrder = async (req, res) => {
  const config = assertRazorpayTestConfig();
  const groupId = typeof req.body?.groupId === 'string' ? req.body.groupId.trim() : '';
  const toUserId = typeof req.body?.toUser === 'string' ? req.body.toUser.trim() : '';
  const requestedAmount = req.body?.amount;

  if (!isValidObjectId(groupId)) {
    throw new AppError('A valid group ID is required.', 400);
  }
  if (!isValidObjectId(toUserId)) {
    throw new AppError('A valid receiver ID is required.', 400);
  }

  const callerId = req.userId.toString();
  const { group, summary } = await loadGroupAndSummary(groupId);

  const memberIds = new Set(group.members.map((m) => m._id.toString()));
  if (!memberIds.has(callerId)) {
    throw new AppError('You do not have permission to access this group.', 403);
  }

  // Only the person who owes can pay their own balance
  const maxPayablePaise = computeMaxPayablePaise({
    balances: summary.balances,
    fromUserId: callerId,
    toUserId,
  });

  const amountPaise = resolveOrderAmountPaise({
    requestedAmount,
    maxPayablePaise,
  });

  const rzpOrder = await createRazorpayOrder({
    amountPaise,
    receipt: `spl_${groupId.slice(-6)}_${Date.now()}`,
    notes: {
      groupId,
      fromUser: callerId,
      toUser: toUserId,
      mode: 'test',
    },
    keyId: config.keyId,
    keySecret: config.keySecret,
  });

  const savedOrder = await PaymentOrder.create({
    groupId: group._id,
    fromUser: callerId,
    toUser: toUserId,
    amountPaise,
    maxPayablePaise,
    currency: 'INR',
    razorpayOrderId: rzpOrder.id,
    status: 'created',
    notes: 'Test payment via Razorpay Checkout',
  });

  const receiver = group.members.find((m) => m._id.toString() === toUserId);

  return sendResponse(res, 201, {
    success: true,
    message: 'Razorpay test order created.',
    data: {
      keyId: config.keyId,
      orderId: savedOrder.razorpayOrderId,
      amount: savedOrder.amountPaise,
      currency: savedOrder.currency,
      paymentOrderId: savedOrder._id.toString(),
      groupName: group.name,
      receiverName: receiver?.name || 'Member',
    },
  });
};

export const verifyTestPayment = async (req, res) => {
  const config = assertRazorpayTestConfig();
  const orderId =
    typeof req.body?.razorpay_order_id === 'string' ? req.body.razorpay_order_id.trim() : '';
  const paymentId =
    typeof req.body?.razorpay_payment_id === 'string' ? req.body.razorpay_payment_id.trim() : '';
  const signature =
    typeof req.body?.razorpay_signature === 'string' ? req.body.razorpay_signature.trim() : '';

  if (!orderId || !paymentId || !signature) {
    throw new AppError('Missing Razorpay payment verification details.', 400);
  }

  const order = await PaymentOrder.findOne({ razorpayOrderId: orderId });
  if (!order) {
    throw new AppError('Payment order not found.', 404);
  }

  if (order.fromUser.toString() !== req.userId.toString()) {
    throw new AppError('Only the payer can verify this payment.', 403);
  }

  const isValid = verifyCheckoutSignature({
    orderId,
    paymentId,
    signature,
    secret: config.keySecret,
  });

  if (!isValid) {
    order.status = 'failed';
    order.failureReason = 'Invalid checkout signature.';
    await order.save();
    throw new AppError('Payment signature verification failed.', 400);
  }

  // Always confirm real payment status with Razorpay before settling
  const payment = await fetchRazorpayPayment({
    paymentId,
    keyId: config.keyId,
    keySecret: config.keySecret,
  });

  if (payment.order_id && payment.order_id !== orderId) {
    order.status = 'failed';
    order.failureReason = 'Payment does not belong to this order.';
    await order.save();
    throw new AppError('Payment order mismatch.', 400);
  }

  if (payment.status !== 'captured') {
    order.razorpayPaymentId = paymentId;
    order.status = payment.status === 'failed' ? 'failed' : 'pending';
    order.failureReason =
      payment.status === 'failed'
        ? payment.error_description || 'Payment failed.'
        : 'Payment is not yet captured.';
    await order.save();

    return sendResponse(res, 200, {
      success: false,
      message:
        payment.status === 'failed'
          ? 'Payment failed. Your balance has not changed.'
          : 'Payment is pending confirmation. Your balance will update once captured.',
      data: {
        status: order.status,
        settled: false,
      },
    });
  }

  const outcome = await recordCapturedTestSettlement({
    razorpayOrderId: orderId,
    razorpayPaymentId: paymentId,
    amountPaise: payment.amount,
  });

  const { settlements, summary } = await loadGroupAndSummary(order.groupId);

  return sendResponse(res, 200, {
    success: true,
    message: outcome.duplicate
      ? 'Test payment was already recorded.'
      : 'Test payment verified and settled.',
    data: {
      status: 'captured',
      settled: true,
      duplicate: outcome.duplicate,
      summary,
      settlementHistory: settlements.map((s) => s.toSafeObject()),
    },
  });
};

export const cancelTestOrder = async (req, res) => {
  const orderId = typeof req.params?.orderId === 'string' ? req.params.orderId.trim() : '';
  if (!orderId) {
    throw new AppError('Order ID is required.', 400);
  }

  const order = await PaymentOrder.findOne({ razorpayOrderId: orderId });
  if (!order) {
    throw new AppError('Payment order not found.', 404);
  }
  if (order.fromUser.toString() !== req.userId.toString()) {
    throw new AppError('Only the payer can cancel this payment order.', 403);
  }

  if (order.status === 'created' || order.status === 'pending') {
    order.status = 'cancelled';
    order.failureReason = 'Checkout cancelled by user.';
    await order.save();
  }

  return sendResponse(res, 200, {
    success: true,
    message: 'Payment cancelled. Your balance has not changed.',
    data: { status: order.status, settled: false },
  });
};
