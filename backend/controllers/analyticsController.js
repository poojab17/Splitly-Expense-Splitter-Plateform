import mongoose from 'mongoose';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';
import AppError from '../utils/AppError.js';
import { sendResponse } from '../utils/response.js';
import { isValidObjectId } from '../validators/groupValidators.js';

const USER_SAFE_PROJECTION = 'name email avatar';
const GROUP_SAFE_PROJECTION = 'name color illustration';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const formatMonthLabel = (monthKey) => {
  if (typeof monthKey !== 'string' || !/^\d{4}-\d{2}$/.test(monthKey)) {
    return monthKey || '';
  }
  const [year, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  const shortMonth = MONTH_NAMES[monthIdx] || monthStr;
  return `${shortMonth} ${year}`;
};

const toPercentage = (part, total) => {
  if (!total || total <= 0 || !part || part <= 0) return 0;
  return Math.round((part / total) * 10000) / 100;
};

const parseStrictDate = (raw, label) => {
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

const parseDateRange = (query = {}) => {
  const fromRaw = typeof query.fromDate === 'string' ? query.fromDate.trim() : '';
  const toRaw = typeof query.toDate === 'string' ? query.toDate.trim() : '';

  let from = null;
  let to = null;

  if (fromRaw) {
    from = parseStrictDate(fromRaw, 'fromDate');
    from.setUTCHours(0, 0, 0, 0);
  }

  if (toRaw) {
    to = parseStrictDate(toRaw, 'toDate');
    to.setUTCHours(23, 59, 59, 999);
  }

  if (from && to && from > to) {
    throw new AppError('Start date cannot be after end date.', 400);
  }

  const dateFilter = {};
  if (from) dateFilter.$gte = from;
  if (to) dateFilter.$lte = to;

  return {
    hasDateFilter: Boolean(from || to),
    dateFilter,
    fromDate: fromRaw || null,
    toDate: toRaw || null,
  };
};

const parseHistoryLimit = (rawLimit) => {
  if (rawLimit === undefined || rawLimit === null || rawLimit === '') {
    return 25;
  }
  const parsed = Number.parseInt(String(rawLimit), 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    return 25;
  }
  return Math.min(parsed, 100);
};

const buildEmptyAnalytics = ({ groups, selectedGroupId, fromDate, toDate }) => ({
  filters: {
    groupId: selectedGroupId || 'all',
    fromDate,
    toDate,
  },
  groups,
  summary: {
    totalSpending: 0,
    expenseCount: 0,
    averageExpense: 0,
    largestExpense: 0,
    groupCount: groups.length,
    topCategory: null,
    highestSpendingMonth: null,
  },
  monthlyTrends: [],
  categoryBreakdown: [],
  highestCategories: [],
  individualContributions: [],
  groupComparison: groups.map((group) => ({
    groupId: group.id,
    name: group.name,
    color: group.color,
    illustration: group.illustration,
    memberCount: group.memberCount,
    totalSpending: 0,
    expenseCount: 0,
    percentage: 0,
    isSelected: selectedGroupId ? group.id === selectedGroupId : true,
  })),
  expenseHistory: [],
  historyMeta: {
    total: 0,
    limit: 25,
  },
});

/**
 * GET /api/analytics
 * Query params:
 *   - groupId (optional, 'all' or valid ObjectId user belongs to)
 *   - fromDate (optional, YYYY-MM-DD)
 *   - toDate (optional, YYYY-MM-DD)
 *   - historyLimit (optional, default 25, max 100)
 */
export const getAnalytics = async (req, res) => {
  const userId = req.userId.toString();
  const { hasDateFilter, dateFilter, fromDate, toDate } = parseDateRange(req.query);
  const historyLimit = parseHistoryLimit(req.query.historyLimit);

  const requestedGroupId =
    typeof req.query.groupId === 'string' ? req.query.groupId.trim() : '';

  const userGroupsDocs = await Group.find({ members: req.userId })
    .select('name color illustration members')
    .sort({ name: 1 })
    .lean();

  const authorizedGroups = userGroupsDocs.map((group) => ({
    id: group._id.toString(),
    name: group.name,
    color: group.color ?? '#e3f0ff',
    illustration: group.illustration ?? 'blue',
    memberCount: Array.isArray(group.members) ? group.members.length : 0,
  }));

  const authorizedGroupIds = userGroupsDocs.map((group) => group._id);
  const authorizedGroupIdSet = new Set(authorizedGroups.map((g) => g.id));

  let selectedGroupId = null;

  if (requestedGroupId && requestedGroupId !== 'all') {
    if (!isValidObjectId(requestedGroupId)) {
      throw new AppError('Invalid group ID.', 400);
    }

    const exists = await Group.exists({ _id: requestedGroupId });
    if (!exists) {
      throw new AppError('Group not found.', 404);
    }

    if (!authorizedGroupIdSet.has(requestedGroupId)) {
      throw new AppError('You do not have permission to view analytics for this group.', 403);
    }

    selectedGroupId = requestedGroupId;
  }

  if (authorizedGroupIds.length === 0) {
    return sendResponse(res, 200, {
      success: true,
      message: 'Analytics fetched successfully.',
      data: buildEmptyAnalytics({
        groups: [],
        selectedGroupId: null,
        fromDate,
        toDate,
      }),
    });
  }

  const scopedGroupMatch = selectedGroupId
    ? new mongoose.Types.ObjectId(selectedGroupId)
    : { $in: authorizedGroupIds };

  const mainMatch = {
    groupId: scopedGroupMatch,
    ...(hasDateFilter ? { date: dateFilter } : {}),
  };

  const comparisonMatch = {
    groupId: { $in: authorizedGroupIds },
    ...(hasDateFilter ? { date: dateFilter } : {}),
  };

  const [facetResults, groupComparisonAgg, historyDocs] = await Promise.all([
    Expense.aggregate([
      { $match: mainMatch },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalSpending: { $sum: '$amount' },
                expenseCount: { $sum: 1 },
                averageExpense: { $avg: '$amount' },
                largestExpense: { $max: '$amount' },
              },
            },
          ],
          monthlyTrends: [
            {
              $group: {
                _id: {
                  $dateToString: {
                    format: '%Y-%m',
                    date: '$date',
                    timezone: 'UTC',
                  },
                },
                totalSpending: { $sum: '$amount' },
                expenseCount: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
          categoryBreakdown: [
            {
              $group: {
                _id: '$category',
                totalSpending: { $sum: '$amount' },
                expenseCount: { $sum: 1 },
              },
            },
            { $sort: { totalSpending: -1, expenseCount: -1, _id: 1 } },
          ],
          contributionsByPayer: [
            {
              $group: {
                _id: '$paidBy',
                totalPaid: { $sum: '$amount' },
                expenseCount: { $sum: 1 },
              },
            },
            {
              $lookup: {
                from: 'users',
                localField: '_id',
                foreignField: '_id',
                as: 'user',
              },
            },
            {
              $unwind: {
                path: '$user',
                preserveNullAndEmptyArrays: true,
              },
            },
            {
              $project: {
                _id: 1,
                totalPaid: 1,
                expenseCount: 1,
                name: '$user.name',
                email: '$user.email',
                avatar: '$user.avatar',
              },
            },
          ],
          contributionsByShare: [
            { $unwind: '$participants' },
            {
              $group: {
                _id: '$participants.user',
                totalShare: { $sum: '$participants.share' },
              },
            },
            {
              $lookup: {
                from: 'users',
                localField: '_id',
                foreignField: '_id',
                as: 'user',
              },
            },
            {
              $unwind: {
                path: '$user',
                preserveNullAndEmptyArrays: true,
              },
            },
            {
              $project: {
                _id: 1,
                totalShare: 1,
                name: '$user.name',
                email: '$user.email',
                avatar: '$user.avatar',
              },
            },
          ],
        },
      },
    ]),
    Expense.aggregate([
      { $match: comparisonMatch },
      {
        $group: {
          _id: '$groupId',
          totalSpending: { $sum: '$amount' },
          expenseCount: { $sum: 1 },
        },
      },
    ]),
    Expense.find(mainMatch)
      .sort({ date: -1, createdAt: -1 })
      .limit(historyLimit)
      .populate('groupId', GROUP_SAFE_PROJECTION)
      .populate('paidBy', USER_SAFE_PROJECTION)
      .populate('createdBy', USER_SAFE_PROJECTION)
      .populate('participants.user', USER_SAFE_PROJECTION),
  ]);

  const facet = facetResults[0] || {};
  const rawSummary = facet.summary?.[0] || {
    totalSpending: 0,
    expenseCount: 0,
    averageExpense: 0,
    largestExpense: 0,
  };

  const totalSpending = rawSummary.totalSpending || 0;
  const expenseCount = rawSummary.expenseCount || 0;
  const averageExpense = rawSummary.averageExpense
    ? Math.round(rawSummary.averageExpense)
    : 0;
  const largestExpense = rawSummary.largestExpense || 0;

  const monthlyTrends = (facet.monthlyTrends || []).map((row) => ({
    month: row._id,
    label: formatMonthLabel(row._id),
    totalSpending: row.totalSpending || 0,
    expenseCount: row.expenseCount || 0,
  }));

  const highestSpendingMonth =
    monthlyTrends.length > 0
      ? monthlyTrends.reduce((best, current) =>
          current.totalSpending > best.totalSpending ? current : best
        )
      : null;

  const categoryBreakdown = (facet.categoryBreakdown || []).map((row) => ({
    category: row._id || 'other',
    totalSpending: row.totalSpending || 0,
    expenseCount: row.expenseCount || 0,
    percentage: toPercentage(row.totalSpending || 0, totalSpending),
  }));

  const highestCategories = categoryBreakdown.slice(0, 5).map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  // Merge paid totals and share totals per member
  const contributorMap = new Map();

  for (const payer of facet.contributionsByPayer || []) {
    if (!payer._id) continue;
    const id = payer._id.toString();
    contributorMap.set(id, {
      userId: id,
      name: payer.name || 'Unknown Member',
      email: payer.email || '',
      avatar: payer.avatar ?? null,
      totalPaid: payer.totalPaid || 0,
      totalShare: 0,
      expenseCount: payer.expenseCount || 0,
      isCurrentUser: id === userId,
    });
  }

  for (const participant of facet.contributionsByShare || []) {
    if (!participant._id) continue;
    const id = participant._id.toString();
    const existing = contributorMap.get(id);
    if (existing) {
      existing.totalShare = participant.totalShare || 0;
      if (!existing.name && participant.name) existing.name = participant.name;
      if (!existing.email && participant.email) existing.email = participant.email;
      if (!existing.avatar && participant.avatar) existing.avatar = participant.avatar;
    } else {
      contributorMap.set(id, {
        userId: id,
        name: participant.name || 'Unknown Member',
        email: participant.email || '',
        avatar: participant.avatar ?? null,
        totalPaid: 0,
        totalShare: participant.totalShare || 0,
        expenseCount: 0,
        isCurrentUser: id === userId,
      });
    }
  }

  const individualContributions = Array.from(contributorMap.values())
    .map((entry) => ({
      ...entry,
      netBalance: entry.totalPaid - entry.totalShare,
      paidPercentage: toPercentage(entry.totalPaid, totalSpending),
    }))
    .sort((a, b) => b.totalPaid - a.totalPaid || b.totalShare - a.totalShare);

  // Build group-wise spending comparison across all authorized groups in the date range
  const groupStatsMap = new Map();
  let allGroupsTotal = 0;
  for (const row of groupComparisonAgg || []) {
    const gid = row._id.toString();
    const total = row.totalSpending || 0;
    allGroupsTotal += total;
    groupStatsMap.set(gid, {
      totalSpending: total,
      expenseCount: row.expenseCount || 0,
    });
  }

  const groupComparison = authorizedGroups
    .map((group) => {
      const stats = groupStatsMap.get(group.id) || {
        totalSpending: 0,
        expenseCount: 0,
      };
      return {
        groupId: group.id,
        name: group.name,
        color: group.color,
        illustration: group.illustration,
        memberCount: group.memberCount,
        totalSpending: stats.totalSpending,
        expenseCount: stats.expenseCount,
        percentage: toPercentage(stats.totalSpending, allGroupsTotal),
        isSelected: selectedGroupId ? group.id === selectedGroupId : true,
      };
    })
    .sort((a, b) => b.totalSpending - a.totalSpending || a.name.localeCompare(b.name));

  return sendResponse(res, 200, {
    success: true,
    message: 'Analytics fetched successfully.',
    data: {
      filters: {
        groupId: selectedGroupId || 'all',
        fromDate,
        toDate,
      },
      groups: authorizedGroups,
      summary: {
        totalSpending,
        expenseCount,
        averageExpense,
        largestExpense,
        groupCount: selectedGroupId ? 1 : authorizedGroups.length,
        topCategory: categoryBreakdown[0] || null,
        highestSpendingMonth,
      },
      monthlyTrends,
      categoryBreakdown,
      highestCategories,
      individualContributions,
      groupComparison,
      expenseHistory: historyDocs.map((expense) => expense.toSafeObject()),
      historyMeta: {
        total: expenseCount,
        limit: historyLimit,
      },
    },
  });
};
