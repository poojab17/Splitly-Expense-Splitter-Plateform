import Group from '../models/Group.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import AppError from '../utils/AppError.js';
import { sendResponse } from '../utils/response.js';
import { runWithOptionalTransaction } from '../utils/dbTransaction.js';
import {
  computeSettlementSummary,
  validateSettlementAgainstBalances,
} from '../utils/settlementCalculator.js';
import { isValidObjectId } from '../validators/groupValidators.js';
import { validateCreateSettlementInput } from '../validators/settlementValidators.js';

const USER_SAFE_PROJECTION = 'name email avatar';
const DUPLICATE_WINDOW_MS = 10 * 1000;

const getMemberIdSet = (group) =>
  new Set(
    (group.members || []).map((member) =>
      member?._id ? member._id.toString() : member.toString()
    )
  );

const isOwner = (group, userId) => {
  const ownerId = group.createdBy?._id ? group.createdBy._id.toString() : group.createdBy.toString();
  return ownerId === userId.toString();
};

const loadAuthorizedGroup = async (groupId, userId, session = null) => {
  if (!isValidObjectId(groupId)) {
    throw new AppError('Invalid group ID.', 400);
  }

  const query = Group.findById(groupId).populate('members', USER_SAFE_PROJECTION);
  if (session) query.session(session);
  const group = await query;

  if (!group) {
    throw new AppError('Group not found.', 404);
  }

  if (!getMemberIdSet(group).has(userId.toString())) {
    throw new AppError('You do not have permission to access this group.', 403);
  }

  return group;
};

const loadGroupFinancials = async (group, session = null) => {
  const expQuery = Expense.find({ groupId: group._id }).lean();
  const setQuery = Settlement.find({ groupId: group._id })
    .populate('fromUser', USER_SAFE_PROJECTION)
    .populate('toUser', USER_SAFE_PROJECTION)
    .populate('recordedBy', USER_SAFE_PROJECTION)
    .sort({ settledAt: -1, createdAt: -1 });

  if (session) {
    expQuery.session(session);
    setQuery.session(session);
  }

  const [expenses, settlements] = await Promise.all([expQuery, setQuery]);
  const summary = computeSettlementSummary({
    members: group.members,
    expenses,
    settlements,
  });

  return { expenses, settlements, summary };
};

export const getGroupBalances = async (req, res) => {
  const group = await loadAuthorizedGroup(req.params.groupId, req.userId);
  const { settlements, summary } = await loadGroupFinancials(group);

  return sendResponse(res, 200, {
    success: true,
    message: 'Group balances calculated successfully.',
    data: {
      groupId: group._id.toString(),
      ...summary,
      settlementHistory: settlements.map((s) => s.toSafeObject()),
    },
  });
};

export const getGroupSettlements = async (req, res) => {
  const group = await loadAuthorizedGroup(req.params.groupId, req.userId);
  const settlements = await Settlement.find({ groupId: group._id })
    .populate('fromUser', USER_SAFE_PROJECTION)
    .populate('toUser', USER_SAFE_PROJECTION)
    .populate('recordedBy', USER_SAFE_PROJECTION)
    .sort({ settledAt: -1, createdAt: -1 });

  return sendResponse(res, 200, {
    success: true,
    message: 'Settlement history fetched successfully.',
    data: {
      settlements: settlements.map((s) => s.toSafeObject()),
    },
  });
};

export const createSettlement = async (req, res) => {
  const { isValid, errors, sanitized } = validateCreateSettlementInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const callerId = req.userId.toString();

  const { result } = await runWithOptionalTransaction(async (session) => {
    const group = await loadAuthorizedGroup(sanitized.groupId, callerId, session);

    // Only the payer, receiver, or group owner can record a settlement
    const allowedToRecord =
      callerId === sanitized.fromUser ||
      callerId === sanitized.toUser ||
      isOwner(group, callerId);

    if (!allowedToRecord) {
      throw new AppError(
        'Only the payer, receiver, or group owner can record this settlement.',
        403
      );
    }

    // Duplicate prevention: idempotency key check
    if (sanitized.idempotencyKey) {
      const existingByKeyQuery = Settlement.findOne({
        groupId: group._id,
        idempotencyKey: sanitized.idempotencyKey,
      });
      if (session) existingByKeyQuery.session(session);
      const existingByKey = await existingByKeyQuery;
      if (existingByKey) {
        throw new AppError('This settlement has already been recorded.', 409);
      }
    }

    // Duplicate prevention: identical settlement recorded within DUPLICATE_WINDOW_MS
    const duplicateCutoff = new Date(Date.now() - DUPLICATE_WINDOW_MS);
    const recentDupQuery = Settlement.findOne({
      groupId: group._id,
      fromUser: sanitized.fromUser,
      toUser: sanitized.toUser,
      amount: sanitized.amount,
      createdAt: { $gte: duplicateCutoff },
    });
    if (session) recentDupQuery.session(session);
    const recentDup = await recentDupQuery;
    if (recentDup) {
      throw new AppError(
        'An identical settlement was just recorded. Please wait a moment before retrying.',
        409
      );
    }

    const { summary: currentSummary } = await loadGroupFinancials(group, session);

    validateSettlementAgainstBalances({
      balances: currentSummary.balances,
      fromUserId: sanitized.fromUser,
      toUserId: sanitized.toUser,
      amountPaise: sanitized.amount,
    });

    const payload = {
      groupId: group._id,
      fromUser: sanitized.fromUser,
      toUser: sanitized.toUser,
      amount: sanitized.amount,
      notes: sanitized.notes,
      settledAt: sanitized.settledAt,
      recordedBy: req.userId,
      ...(sanitized.idempotencyKey ? { idempotencyKey: sanitized.idempotencyKey } : {}),
    };

    const createdDocs = await Settlement.create([payload], session ? { session } : {});
    const created = createdDocs[0];

    const updateGroupQuery = Group.findByIdAndUpdate(
      group._id,
      { $set: { updatedAt: new Date() } },
      session ? { session } : {}
    );
    await updateGroupQuery;

    // Recalculate authoritative balances after recording the settlement
    const { settlements: updatedSettlements, summary: updatedSummary } =
      await loadGroupFinancials(group, session);

    const populatedSettlement = updatedSettlements.find(
      (s) => s._id.toString() === created._id.toString()
    );

    return {
      settlement: populatedSettlement
        ? populatedSettlement.toSafeObject()
        : created.toSafeObject(),
      summary: updatedSummary,
      settlementHistory: updatedSettlements.map((s) => s.toSafeObject()),
    };
  });

  return sendResponse(res, 201, {
    success: true,
    message: 'Settlement recorded successfully.',
    data: result,
  });
};
