import Expense, { EXPENSE_CATEGORIES } from '../models/Expense.js';
import Group from '../models/Group.js';
import AppError from '../utils/AppError.js';
import { sendResponse } from '../utils/response.js';
import {
  assertGroupMembershipForExpense,
  computeSplits,
} from '../utils/splitCalculator.js';
import { isValidObjectId } from '../validators/groupValidators.js';
import {
  validateCreateExpenseInput,
  validateUpdateExpenseInput,
} from '../validators/expenseValidators.js';

const USER_SAFE_PROJECTION = 'name email avatar';
const GROUP_SAFE_PROJECTION = 'name color illustration';

const populateExpense = (query) =>
  query
    .populate('groupId', GROUP_SAFE_PROJECTION)
    .populate('paidBy', USER_SAFE_PROJECTION)
    .populate('createdBy', USER_SAFE_PROJECTION)
    .populate('participants.user', USER_SAFE_PROJECTION);

const getMemberIdSet = (group) =>
  new Set(
    (group.members || []).map((member) =>
      member?._id ? member._id.toString() : member.toString()
    )
  );

const touchGroupActivity = async (groupId) => {
  await Group.findByIdAndUpdate(groupId, { $set: { updatedAt: new Date() } });
};

const parseStrictFilterDate = (raw, label) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    const check = new Date(Date.UTC(y, m - 1, d));
    if (
      check.getUTCFullYear() !== y ||
      check.getUTCMonth() !== m - 1 ||
      check.getUTCDate() !== d
    ) {
      throw new AppError(`Invalid ${label} filter.`, 400);
    }
    return check;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Invalid ${label} filter.`, 400);
  }
  return parsed;
};

const buildExpenseFilters = (query = {}) => {
  const filters = {};

  const category = typeof query.category === 'string' ? query.category.trim().toLowerCase() : '';
  if (category && category !== 'all') {
    if (!EXPENSE_CATEGORIES.includes(category)) {
      throw new AppError(`Invalid category filter: ${category}.`, 400);
    }
    filters.category = category;
  }

  const payer = typeof query.paidBy === 'string'
    ? query.paidBy.trim()
    : typeof query.payer === 'string'
      ? query.payer.trim()
      : '';
  if (payer && payer !== 'all') {
    if (!isValidObjectId(payer)) {
      throw new AppError('Invalid payer ID filter.', 400);
    }
    filters.paidBy = payer;
  }

  if (typeof query.date === 'string' && query.date.trim()) {
    const target = parseStrictFilterDate(query.date.trim(), 'date');
    const start = new Date(target);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(target);
    end.setUTCHours(23, 59, 59, 999);
    filters.date = { $gte: start, $lte: end };
  } else {
    const fromRaw = typeof query.fromDate === 'string' ? query.fromDate.trim() : '';
    const toRaw = typeof query.toDate === 'string' ? query.toDate.trim() : '';
    if (fromRaw || toRaw) {
      filters.date = {};
      if (fromRaw) {
        const from = parseStrictFilterDate(fromRaw, 'fromDate');
        from.setUTCHours(0, 0, 0, 0);
        filters.date.$gte = from;
      }
      if (toRaw) {
        const to = parseStrictFilterDate(toRaw, 'toDate');
        to.setUTCHours(23, 59, 59, 999);
        filters.date.$lte = to;
      }
    }
  }

  return filters;
};

export const createExpense = async (req, res) => {
  const { isValid, errors, sanitized } = validateCreateExpenseInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const group = await Group.findById(sanitized.groupId);
  if (!group) {
    throw new AppError('Group not found.', 404);
  }

  const memberIds = getMemberIdSet(group);
  if (!memberIds.has(req.userId.toString())) {
    throw new AppError('Only group members can create expenses in this group.', 403);
  }

  assertGroupMembershipForExpense(group, sanitized.paidBy, sanitized.participants);

  const computedParticipants = computeSplits({
    splitType: sanitized.splitType,
    amountPaise: sanitized.amount,
    participants: sanitized.participants,
  });

  const created = await Expense.create({
    groupId: group._id,
    description: sanitized.description,
    amount: sanitized.amount,
    paidBy: sanitized.paidBy,
    participants: computedParticipants,
    splitType: sanitized.splitType,
    category: sanitized.category,
    date: sanitized.date,
    notes: sanitized.notes,
    createdBy: req.userId,
  });

  await touchGroupActivity(group._id);

  const expense = await populateExpense(Expense.findById(created._id));

  return sendResponse(res, 201, {
    success: true,
    message: 'Expense added successfully.',
    data: {
      expense: expense.toSafeObject(),
    },
  });
};

export const getExpenses = async (req, res) => {
  const filters = buildExpenseFilters(req.query);

  const requestedGroupId =
    typeof req.query.groupId === 'string' ? req.query.groupId.trim() : '';

  if (requestedGroupId && requestedGroupId !== 'all') {
    if (!isValidObjectId(requestedGroupId)) {
      throw new AppError('Invalid group ID.', 400);
    }

    const group = await Group.findById(requestedGroupId);
    if (!group) {
      throw new AppError('Group not found.', 404);
    }

    if (!getMemberIdSet(group).has(req.userId.toString())) {
      throw new AppError('You do not have permission to view expenses for this group.', 403);
    }

    filters.groupId = group._id;
  } else {
    const userGroups = await Group.find({ members: req.userId }).select('_id');
    const groupIds = userGroups.map((g) => g._id);
    if (groupIds.length === 0) {
      return sendResponse(res, 200, {
        success: true,
        message: 'Expenses fetched successfully.',
        data: { expenses: [] },
      });
    }
    filters.groupId = { $in: groupIds };
  }

  const expenses = await populateExpense(
    Expense.find(filters).sort({ date: -1, createdAt: -1 })
  );

  return sendResponse(res, 200, {
    success: true,
    message: 'Expenses fetched successfully.',
    data: {
      expenses: expenses.map((expense) => expense.toSafeObject()),
    },
  });
};

/**
 * Handles both GET /api/expenses/:groupId and GET /api/expenses/:id.
 * Checks Group first (returning list of expenses for that group), then Expense (returning single expense).
 */
export const getExpensesByGroupOrId = async (req, res) => {
  const paramId = req.params.id;
  if (!isValidObjectId(paramId)) {
    throw new AppError('Invalid group or expense ID.', 400);
  }

  const group = await Group.findById(paramId);
  if (group) {
    if (!getMemberIdSet(group).has(req.userId.toString())) {
      throw new AppError('You do not have permission to view expenses for this group.', 403);
    }

    const filters = {
      ...buildExpenseFilters(req.query),
      groupId: group._id,
    };

    const expenses = await populateExpense(
      Expense.find(filters).sort({ date: -1, createdAt: -1 })
    );

    return sendResponse(res, 200, {
      success: true,
      message: 'Group expenses fetched successfully.',
      data: {
        expenses: expenses.map((expense) => expense.toSafeObject()),
      },
    });
  }

  const expense = await populateExpense(Expense.findById(paramId));
  if (!expense) {
    throw new AppError('Expense or group not found.', 404);
  }

  const expenseGroupId = expense.groupId?._id ? expense.groupId._id : expense.groupId;
  const expenseGroup = await Group.findById(expenseGroupId);
  if (!expenseGroup || !getMemberIdSet(expenseGroup).has(req.userId.toString())) {
    throw new AppError('You do not have permission to view this expense.', 403);
  }

  return sendResponse(res, 200, {
    success: true,
    message: 'Expense fetched successfully.',
    data: {
      expense: expense.toSafeObject(),
    },
  });
};

export const updateExpense = async (req, res) => {
  const expenseId = req.params.id;
  if (!isValidObjectId(expenseId)) {
    throw new AppError('Invalid expense ID.', 400);
  }

  const expense = await Expense.findById(expenseId);
  if (!expense) {
    throw new AppError('Expense not found.', 404);
  }

  const group = await Group.findById(expense.groupId);
  if (!group) {
    throw new AppError('Associated group not found.', 404);
  }

  if (!getMemberIdSet(group).has(req.userId.toString())) {
    throw new AppError('Only group members can update this expense.', 403);
  }

  const { isValid, errors, sanitized } = validateUpdateExpenseInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const nextAmount = sanitized.amount ?? expense.amount;
  const nextPaidBy = sanitized.paidBy ?? expense.paidBy;
  const nextSplitType = sanitized.splitType ?? expense.splitType;
  const nextParticipantsInput =
    sanitized.participants ??
    expense.participants.map((p) => ({
      user: p.user.toString(),
      share: p.share,
      ...(typeof p.percentageBps === 'number' ? { percentageBps: p.percentageBps } : {}),
      ...(typeof p.sharesCount === 'number' ? { sharesCount: p.sharesCount } : {}),
    }));

  assertGroupMembershipForExpense(group, nextPaidBy, nextParticipantsInput);

  if (sanitized.description !== undefined) expense.description = sanitized.description;
  if (sanitized.amount !== undefined) expense.amount = sanitized.amount;
  if (sanitized.paidBy !== undefined) expense.paidBy = sanitized.paidBy;
  if (sanitized.splitType !== undefined) expense.splitType = sanitized.splitType;
  if (sanitized.category !== undefined) expense.category = sanitized.category;
  if (sanitized.date !== undefined) expense.date = sanitized.date;
  if (sanitized.notes !== undefined) expense.notes = sanitized.notes;

  if (
    sanitized.amount !== undefined ||
    sanitized.participants !== undefined ||
    sanitized.splitType !== undefined
  ) {
    expense.participants = computeSplits({
      splitType: nextSplitType,
      amountPaise: nextAmount,
      participants: nextParticipantsInput,
    });
  }

  await expense.save();
  await touchGroupActivity(group._id);

  const updated = await populateExpense(Expense.findById(expense._id));

  return sendResponse(res, 200, {
    success: true,
    message: 'Expense updated successfully.',
    data: {
      expense: updated.toSafeObject(),
    },
  });
};

export const deleteExpense = async (req, res) => {
  const expenseId = req.params.id;
  if (!isValidObjectId(expenseId)) {
    throw new AppError('Invalid expense ID.', 400);
  }

  const expense = await Expense.findById(expenseId);
  if (!expense) {
    throw new AppError('Expense not found.', 404);
  }

  const group = await Group.findById(expense.groupId);
  if (!group) {
    throw new AppError('Associated group not found.', 404);
  }

  if (!getMemberIdSet(group).has(req.userId.toString())) {
    throw new AppError('Only group members can delete this expense.', 403);
  }

  await expense.deleteOne();
  await touchGroupActivity(group._id);

  return sendResponse(res, 200, {
    success: true,
    message: 'Expense deleted successfully.',
    data: null,
  });
};
