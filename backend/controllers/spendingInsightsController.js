import mongoose from 'mongoose';
import Expense from '../models/Expense.js';
import Group from '../models/Group.js';
import Budget from '../models/Budget.js';
import { sendResponse } from '../utils/response.js';
import {
  analyzeUserSpending,
  resolvePeriodRanges,
} from '../services/analyticsService.js';
import { generateSpendingInsightsWithGemini } from '../services/geminiInsightsService.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const HISTORY_LOOKBACK_DAYS = 180;

const fetchUserPersonalExpenses = async (userId, startDate, endDate) => {
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const groups = await Group.find({ members: userObjectId }).select('_id name').lean();
  if (groups.length === 0) return [];

  const groupIds = groups.map((g) => g._id);

  // Aggregation extracts strictly the authenticated user's assigned share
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
      $lookup: {
        from: 'groups',
        localField: 'groupId',
        foreignField: '_id',
        as: 'groupDoc',
      },
    },
    {
      $unwind: {
        path: '$groupDoc',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $project: {
        _id: 0,
        id: { $toString: '$_id' },
        description: 1,
        category: { $ifNull: ['$category', 'other'] },
        date: 1,
        totalAmountPaise: '$amount',
        sharePaise: '$participants.share',
        groupId: { $toString: '$groupId' },
        groupName: '$groupDoc.name',
      },
    },
    { $sort: { date: -1 } },
  ]);
};

export const createSpendingInsightsHandler = ({
  fetchExpenses = fetchUserPersonalExpenses,
  fetchBudgets = (userId) => Budget.find({ userId }).lean(),
  generateInsights = generateSpendingInsightsWithGemini,
  now = () => new Date(),
} = {}) => {
  return async (req, res) => {
    const referenceDate = now();
    const ranges = resolvePeriodRanges(req.query?.period || 'month', referenceDate);

    // Ensure history covers at least HISTORY_LOOKBACK_DAYS and start of current month for budget forecast
    const monthStart = new Date(
      Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), 1, 0, 0, 0, 0)
    );
    const lookbackStart = new Date(referenceDate.getTime() - HISTORY_LOOKBACK_DAYS * MS_PER_DAY);
    const queryStart = new Date(
      Math.min(lookbackStart.getTime(), ranges.previousStart.getTime(), monthStart.getTime())
    );
    const queryEnd = ranges.currentEnd;

    const [allUserExpenses, budgets] = await Promise.all([
      fetchExpenses(req.userId.toString(), queryStart, queryEnd),
      fetchBudgets(req.userId.toString()),
    ]);

    const currentExpenses = [];
    const previousExpenses = [];
    const monthExpenses = [];

    for (const exp of allUserExpenses) {
      const expTime = new Date(exp.date).getTime();
      if (expTime >= ranges.currentStart.getTime() && expTime <= ranges.currentEnd.getTime()) {
        currentExpenses.push(exp);
      }
      if (expTime >= ranges.previousStart.getTime() && expTime <= ranges.previousEnd.getTime()) {
        previousExpenses.push(exp);
      }
      if (expTime >= monthStart.getTime() && expTime <= ranges.currentEnd.getTime()) {
        monthExpenses.push(exp);
      }
    }

    const analytics = analyzeUserSpending({
      currentExpenses,
      previousExpenses,
      historyExpenses: allUserExpenses,
      monthExpenses,
      budgets,
      period: ranges.period,
      referenceDate,
    });

    const aiCommentary = await generateInsights({ analytics });

    return sendResponse(res, 200, {
      success: true,
      message: 'Spending insights generated successfully.',
      data: {
        ...analytics,
        aiStatus: aiCommentary.aiStatus,
        aiSummary: aiCommentary.aiSummary,
        insights: aiCommentary.insights,
        suggestions: aiCommentary.suggestions,
      },
    });
  };
};

export const getSpendingInsights = createSpendingInsightsHandler();
