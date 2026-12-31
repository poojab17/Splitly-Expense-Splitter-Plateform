import mongoose from 'mongoose';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000; // Asia/Kolkata is fixed UTC+05:30

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Computes the exact UTC [start, end] instants covering the calendar month
 * of `referenceDate` in the Asia/Kolkata (IST, UTC+05:30) timezone.
 */
export const getKolkataMonthRange = (referenceDate = new Date()) => {
  const refMs = new Date(referenceDate).getTime();
  const istShifted = new Date(refMs + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = istShifted.getUTCMonth();

  const startMs = Date.UTC(year, month, 1, 0, 0, 0, 0) - IST_OFFSET_MS;
  const nextMonthYear = month === 11 ? year + 1 : year;
  const nextMonthIndex = month === 11 ? 0 : month + 1;
  const endMs = Date.UTC(nextMonthYear, nextMonthIndex, 1, 0, 0, 0, 0) - IST_OFFSET_MS - 1;

  return {
    year,
    month: month + 1,
    monthLabel: `${MONTH_NAMES[month]} ${year}`,
    start: new Date(startMs),
    end: new Date(endMs),
  };
};

const evaluateBudgetStatus = (percentageUsed) => {
  if (percentageUsed >= 100) return 'over';
  if (percentageUsed >= 80) return 'warning';
  return 'ok';
};

const buildBudgetEntry = (budget, spentPaise) => {
  const limitPaise = budget.monthlyLimit;
  const remainingPaise = limitPaise - spentPaise;
  const percentageUsed =
    limitPaise > 0 ? Math.round((spentPaise / limitPaise) * 10000) / 100 : 0;

  return {
    id: budget.id || budget._id?.toString() || null,
    category: budget.category,
    monthlyLimit: limitPaise,
    spent: spentPaise,
    remaining: remainingPaise,
    percentageUsed,
    status: evaluateBudgetStatus(percentageUsed),
  };
};

/**
 * Pure calculation of monthly budget usage strictly from the user's SHARE
 * of expenses dated in the current Asia/Kolkata month.
 * Settlements and full group totals / paid amounts are never counted.
 */
export const calculateBudgetUsage = ({
  budgets = [],
  userShareExpenses = [],
  referenceDate = new Date(),
} = {}) => {
  const range = getKolkataMonthRange(referenceDate);
  const startMs = range.start.getTime();
  const endMs = range.end.getTime();

  let totalSpent = 0;
  const spentByCategory = new Map();

  for (const exp of userShareExpenses) {
    if (!exp || exp.type === 'settlement') continue;
    const expMs = new Date(exp.date).getTime();
    if (Number.isNaN(expMs) || expMs < startMs || expMs > endMs) continue;

    const share = Number(exp.sharePaise);
    if (!Number.isFinite(share) || share <= 0) continue;

    const roundedShare = Math.round(share);
    totalSpent += roundedShare;
    const cat = typeof exp.category === 'string' && exp.category.trim() ? exp.category.trim().toLowerCase() : 'other';
    spentByCategory.set(cat, (spentByCategory.get(cat) || 0) + roundedShare);
  }

  let overall = null;
  const categories = [];

  for (const budget of budgets) {
    if (!budget || !Number.isInteger(budget.monthlyLimit) || budget.monthlyLimit <= 0) {
      continue;
    }
    if (budget.category === 'overall') {
      overall = buildBudgetEntry(budget, totalSpent);
    } else {
      categories.push(buildBudgetEntry(budget, spentByCategory.get(budget.category) || 0));
    }
  }

  categories.sort((a, b) => b.percentageUsed - a.percentageUsed || a.category.localeCompare(b.category));

  return {
    timezone: 'Asia/Kolkata',
    monthLabel: range.monthLabel,
    periodStart: range.start.toISOString(),
    periodEnd: range.end.toISOString(),
    totalSpent,
    overall,
    categories,
  };
};

/**
 * Fetches strictly the authenticated user's assigned share of expenses dated
 * within [startDate, endDate] across groups they belong to.
 */
export const fetchUserMonthlyShares = async (userId, startDate, endDate) => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const groups = await Group.find({ members: userObjectId }).select('_id').lean();
  if (groups.length === 0) return [];

  const groupIds = groups.map((g) => g._id);

  return Expense.aggregate([
    {
      $match: {
        groupId: { $in: groupIds },
        'participants.user': userObjectId,
        date: { $gte: startDate, $lte: endDate },
      },
    },
    { $unwind: '$participants' },
    {
      $match: {
        'participants.user': userObjectId,
      },
    },
    {
      $project: {
        _id: 0,
        category: { $ifNull: ['$category', 'other'] },
        date: 1,
        sharePaise: '$participants.share',
      },
    },
  ]);
};
