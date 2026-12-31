import Budget, { BUDGET_CATEGORIES } from '../models/Budget.js';
import AppError from '../utils/AppError.js';
import { sendResponse } from '../utils/response.js';
import { isValidObjectId } from '../validators/groupValidators.js';
import {
  calculateBudgetUsage,
  fetchUserMonthlyShares,
  getKolkataMonthRange,
} from '../services/budgetSummaryService.js';

export const parsePositivePaise = (raw) => {
  if (typeof raw === 'boolean' || raw === null || raw === undefined || raw === '') {
    return null;
  }
  if (typeof raw === 'string' && !/^\d+$/.test(raw.trim())) {
    return null;
  }
  if (typeof raw !== 'number' && typeof raw !== 'string') {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num <= 0) {
    return null;
  }
  return num;
};

export const getBudgetSummary = async (req, res) => {
  const referenceDate = new Date();
  const range = getKolkataMonthRange(referenceDate);

  const [budgets, userShareExpenses] = await Promise.all([
    Budget.find({ userId: req.userId }).lean(),
    fetchUserMonthlyShares(req.userId, range.start, range.end),
  ]);

  const summary = calculateBudgetUsage({
    budgets,
    userShareExpenses,
    referenceDate,
  });

  return sendResponse(res, 200, {
    success: true,
    message: 'Monthly budget summary fetched successfully.',
    data: summary,
  });
};

export const getBudgets = async (req, res) => {
  const budgets = await Budget.find({ userId: req.userId }).sort({ category: 1 });
  return sendResponse(res, 200, {
    success: true,
    message: 'Budgets fetched successfully.',
    data: { budgets: budgets.map((b) => b.toSafeObject()) },
  });
};

export const upsertBudget = async (req, res) => {
  const category =
    typeof req.body?.category === 'string' && req.body.category.trim()
      ? req.body.category.trim().toLowerCase()
      : 'overall';

  if (!BUDGET_CATEGORIES.includes(category)) {
    throw new AppError(
      `Invalid budget category "${category}". Allowed: ${BUDGET_CATEGORIES.join(', ')}.`,
      400
    );
  }

  const monthlyLimit = parsePositivePaise(req.body?.monthlyLimit);
  if (monthlyLimit === null) {
    throw new AppError('Monthly budget limit must be a positive integer in paise.', 400);
  }

  const budget = await Budget.findOneAndUpdate(
    { userId: req.userId, category },
    { $set: { monthlyLimit, currency: 'INR' } },
    { returnDocument: 'after', upsert: true, runValidators: true }
  );

  return sendResponse(res, 200, {
    success: true,
    message: 'Budget saved successfully.',
    data: { budget: budget.toSafeObject() },
  });
};

export const deleteBudget = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new AppError('Invalid budget ID.', 400);
  }

  const deleted = await Budget.findOneAndDelete({ _id: id, userId: req.userId });
  if (!deleted) {
    throw new AppError('Budget not found.', 404);
  }

  return sendResponse(res, 200, {
    success: true,
    message: 'Budget deleted successfully.',
    data: null,
  });
};
