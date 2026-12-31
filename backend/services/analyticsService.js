import AppError from '../utils/AppError.js';

export const ALLOWED_INSIGHT_PERIODS = ['7d', '30d', '90d', 'month'];

const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

const formatDateISO = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatShortDayLabel = (isoDate) => {
  const [year, month, day] = isoDate.split('-').map(Number);
  const shortMonth = MONTH_NAMES[(month || 1) - 1]?.slice(0, 3) || '';
  return `${shortMonth} ${day}`;
};

const startOfUTCDay = (date) => {
  const d = new Date(date);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

const endOfUTCDay = (date) => {
  const d = new Date(date);
  d.setUTCHours(23, 59, 59, 999);
  return d;
};

const daysInUTCMonth = (year, monthIndex) =>
  new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

/**
 * Validates period query parameter and computes exact UTC date boundaries
 * for both current and previous comparison periods.
 */
export const resolvePeriodRanges = (rawPeriod = 'month', referenceDate = new Date()) => {
  const period =
    typeof rawPeriod === 'string' && rawPeriod.trim()
      ? rawPeriod.trim().toLowerCase()
      : 'month';

  if (!ALLOWED_INSIGHT_PERIODS.includes(period)) {
    throw new AppError(
      `Invalid period "${rawPeriod}". Allowed values: ${ALLOWED_INSIGHT_PERIODS.join(', ')}.`,
      400
    );
  }

  const ref = new Date(referenceDate);
  const refEnd = endOfUTCDay(ref);

  if (period === 'month') {
    const year = ref.getUTCFullYear();
    const month = ref.getUTCMonth();

    const currentStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    const currentEnd = refEnd;

    const prevMonthYear = month === 0 ? year - 1 : year;
    const prevMonthIndex = month === 0 ? 11 : month - 1;
    const prevMonthDays = daysInUTCMonth(prevMonthYear, prevMonthIndex);

    const previousStart = new Date(Date.UTC(prevMonthYear, prevMonthIndex, 1, 0, 0, 0, 0));
    const previousEnd = new Date(
      Date.UTC(prevMonthYear, prevMonthIndex, prevMonthDays, 23, 59, 59, 999)
    );

    const totalDaysInMonth = daysInUTCMonth(year, month);
    const elapsedDays = Math.max(1, ref.getUTCDate());
    const daysRemaining = Math.max(0, totalDaysInMonth - elapsedDays);

    return {
      period,
      label: `${MONTH_NAMES[month]} ${year}`,
      previousLabel: `${MONTH_NAMES[prevMonthIndex]} ${prevMonthYear}`,
      currentStart,
      currentEnd,
      previousStart,
      previousEnd,
      elapsedDays,
      totalDaysInPeriod: totalDaysInMonth,
      daysRemaining,
    };
  }

  const dayCount = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const currentStart = startOfUTCDay(new Date(ref.getTime() - (dayCount - 1) * MS_PER_DAY));
  const previousEnd = endOfUTCDay(new Date(currentStart.getTime() - MS_PER_DAY));
  const previousStart = startOfUTCDay(new Date(previousEnd.getTime() - (dayCount - 1) * MS_PER_DAY));

  return {
    period,
    label: `Last ${dayCount} days`,
    previousLabel: `Previous ${dayCount} days`,
    currentStart,
    currentEnd: refEnd,
    previousStart,
    previousEnd,
    elapsedDays: dayCount,
    totalDaysInPeriod: dayCount,
    daysRemaining: 0,
  };
};

/**
 * Calculates percentage change rounded to 2 decimal places.
 * Returns null when previous === 0 to avoid division by zero or misleading percentages.
 */
export const calculatePercentageChange = (current, previous) => {
  if (typeof previous !== 'number' || previous <= 0) {
    return null;
  }
  const raw = ((current - previous) / previous) * 100;
  return Math.round(raw * 100) / 100;
};

const round2 = (value) => Math.round(value * 100) / 100;

const computeMean = (values) => {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
};

const computeStdDev = (values, mean) => {
  if (values.length < 2) return 0;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
};

const computeMedian = (values) => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
};

/**
 * Aggregates personal spending (user's assigned share in paise) by category
 * and compares current period against previous period.
 */
export const computeCategoryBreakdown = (
  currentExpenses = [],
  previousExpenses = [],
  totalSpent = 0
) => {
  const currentMap = new Map();
  for (const exp of currentExpenses) {
    const cat = exp.category || 'other';
    const prev = currentMap.get(cat) || { amount: 0, expenseCount: 0 };
    currentMap.set(cat, {
      amount: prev.amount + (exp.sharePaise || 0),
      expenseCount: prev.expenseCount + 1,
    });
  }

  const prevMap = new Map();
  for (const exp of previousExpenses) {
    const cat = exp.category || 'other';
    prevMap.set(cat, (prevMap.get(cat) || 0) + (exp.sharePaise || 0));
  }

  const categories = new Set([...currentMap.keys(), ...prevMap.keys()]);

  const breakdown = Array.from(categories)
    .map((category) => {
      const curr = currentMap.get(category) || { amount: 0, expenseCount: 0 };
      const previousAmount = prevMap.get(category) || 0;
      const difference = curr.amount - previousAmount;
      const percentageChange = calculatePercentageChange(curr.amount, previousAmount);
      const percentageOfTotal =
        totalSpent > 0 ? round2((curr.amount / totalSpent) * 100) : 0;

      return {
        category,
        amount: curr.amount,
        previousAmount,
        difference,
        percentageChange,
        isNewSpending: previousAmount === 0 && curr.amount > 0,
        percentageOfTotal,
        expenseCount: curr.expenseCount,
      };
    })
    .filter((entry) => entry.amount > 0 || entry.previousAmount > 0)
    .sort((a, b) => b.amount - a.amount || b.previousAmount - a.previousAmount);

  return breakdown;
};

/**
 * Builds a continuous day-by-day spending series in paise for Recharts.
 */
export const computeDailyTrend = (expenses = [], currentStart, currentEnd) => {
  const dayTotals = new Map();
  for (const exp of expenses) {
    const iso = formatDateISO(exp.date);
    const prev = dayTotals.get(iso) || { amount: 0, expenseCount: 0 };
    dayTotals.set(iso, {
      amount: prev.amount + (exp.sharePaise || 0),
      expenseCount: prev.expenseCount + 1,
    });
  }

  const startDay = startOfUTCDay(currentStart);
  const endDay = startOfUTCDay(currentEnd);
  const series = [];

  for (
    let cursor = new Date(startDay);
    cursor <= endDay;
    cursor = new Date(cursor.getTime() + MS_PER_DAY)
  ) {
    const iso = formatDateISO(cursor);
    const stats = dayTotals.get(iso) || { amount: 0, expenseCount: 0 };
    series.push({
      date: iso,
      label: formatShortDayLabel(iso),
      amount: stats.amount,
      expenseCount: stats.expenseCount,
    });
  }

  let highestSpendingDay = null;
  for (const day of series) {
    if (day.amount > 0 && (!highestSpendingDay || day.amount > highestSpendingDay.amount)) {
      highestSpendingDay = day;
    }
  }

  return { dailyTrend: series, highestSpendingDay };
};

/**
 * Detects statistically unusual expenses within the user's actual history.
 * Uses leave-one-out category baseline (mean, standard deviation, median) so
 * an outlier does not mask itself. Avoids flagging normal mild variations.
 */
export const detectUnusualExpenses = (
  currentExpenses = [],
  historyExpenses = [],
  { minBaselineCount = 3, zThreshold = 1.8, medianMultiplier = 2.0 } = {}
) => {
  const byCategory = new Map();
  for (const exp of historyExpenses) {
    if (!exp || typeof exp.sharePaise !== 'number' || exp.sharePaise <= 0) continue;
    const cat = exp.category || 'other';
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat).push(exp);
  }

  const unusual = [];

  for (const exp of currentExpenses) {
    const amount = exp.sharePaise || 0;
    if (amount <= 0) continue;

    const cat = exp.category || 'other';
    const catExpenses = byCategory.get(cat) || [];

    // Leave-one-out baseline so the candidate doesn't inflate its own average
    const baselineAmounts = catExpenses
      .filter((item) => item.id !== exp.id)
      .map((item) => item.sharePaise);

    if (baselineAmounts.length < minBaselineCount) continue;

    const mean = computeMean(baselineAmounts);
    const stdDev = computeStdDev(baselineAmounts, mean);
    const median = computeMedian(baselineAmounts);

    if (median <= 0 || mean <= 0) continue;

    const ratioToMedian = amount / median;
    const zScore = stdDev > 0 ? (amount - mean) / stdDev : 0;

    const isStatisticalOutlier =
      stdDev > 0
        ? zScore >= zThreshold && ratioToMedian >= medianMultiplier
        : ratioToMedian >= 2.5;

    if (!isStatisticalOutlier) continue;

    const severity =
      ratioToMedian >= 3.5 || zScore >= 3.0 ? 'high' : 'medium';

    const typicalRupees = Math.round(mean / 100);
    const amountRupees = Math.round(amount / 100);
    const multipleText = ratioToMedian.toFixed(1).replace(/\.0$/, '');

    const reason =
      stdDev > 0
        ? `Your share (₹${amountRupees.toLocaleString('en-IN')}) is ${multipleText}× your typical ${cat} median and well above your usual average of ₹${typicalRupees.toLocaleString('en-IN')}.`
        : `Your share (₹${amountRupees.toLocaleString('en-IN')}) is ${multipleText}× higher than your usual ${cat} expense of ₹${typicalRupees.toLocaleString('en-IN')}.`;

    const detectionScore =
      stdDev > 0 ? round2(Math.min(100, zScore * 20)) : round2(Math.min(100, ratioToMedian * 22));

    unusual.push({
      expenseId: exp.id,
      description: exp.description,
      amount,
      totalExpenseAmount: exp.totalAmountPaise ?? amount,
      category: cat,
      date: formatDateISO(exp.date),
      groupName: exp.groupName || null,
      typicalAverage: Math.round(mean),
      median: Math.round(median),
      zScore: round2(zScore),
      ratioToMedian: round2(ratioToMedian),
      detectionScore,
      severity,
      reason,
    });
  }

  return unusual.sort((a, b) => b.detectionScore - a.detectionScore || b.amount - a.amount);
};

/**
 * Predicts month-end spending vs configured monthly budgets (overall + per-category).
 */
export const computeBudgetPrediction = ({
  budgets = [],
  monthExpenses = [],
  referenceDate = new Date(),
}) => {
  if (!Array.isArray(budgets) || budgets.length === 0) {
    return {
      hasBudget: false,
      overall: null,
      categories: [],
    };
  }

  const ref = new Date(referenceDate);
  const year = ref.getUTCFullYear();
  const month = ref.getUTCMonth();
  const daysInMonth = daysInUTCMonth(year, month);
  const daysElapsed = Math.max(1, ref.getUTCDate());
  const daysRemaining = Math.max(0, daysInMonth - daysElapsed);

  const totalMonthSpent = monthExpenses.reduce((sum, e) => sum + (e.sharePaise || 0), 0);
  const spentByCategory = new Map();
  for (const exp of monthExpenses) {
    const cat = exp.category || 'other';
    spentByCategory.set(cat, (spentByCategory.get(cat) || 0) + (exp.sharePaise || 0));
  }

  const evaluateSingleBudget = (budget, spent) => {
    const limit = budget.monthlyLimit;
    const remaining = limit - spent;
    const percentageUsed = limit > 0 ? round2((spent / limit) * 100) : 0;
    const averageDailySpending = Math.round(spent / daysElapsed);
    const predictedMonthEnd = Math.round(averageDailySpending * daysInMonth);
    const projectedOverrunAmount = Math.max(0, predictedMonthEnd - limit);
    const isLikelyToExceed = predictedMonthEnd > limit || spent > limit;

    let status = 'on_track';
    if (spent > limit) {
      status = 'exceeded';
    } else if (isLikelyToExceed) {
      status = 'likely_to_exceed';
    } else if (percentageUsed >= 80) {
      status = 'warning';
    }

    return {
      id: budget.id || budget._id?.toString(),
      category: budget.category,
      monthlyLimit: limit,
      spent,
      remaining,
      percentageUsed,
      averageDailySpending,
      daysElapsed,
      daysRemaining,
      daysInMonth,
      predictedMonthEnd,
      projectedOverrunAmount,
      isLikelyToExceed,
      status,
    };
  };

  let overall = null;
  const categories = [];

  for (const budget of budgets) {
    if (budget.category === 'overall') {
      overall = evaluateSingleBudget(budget, totalMonthSpent);
    } else {
      categories.push(
        evaluateSingleBudget(budget, spentByCategory.get(budget.category) || 0)
      );
    }
  }

  categories.sort((a, b) => b.percentageUsed - a.percentageUsed);

  return {
    hasBudget: true,
    overall,
    categories,
  };
};

/**
 * Main pure analytics entrypoint combining all deterministic calculations.
 * All amounts are strictly integer paise representing the user's assigned share.
 */
export const analyzeUserSpending = ({
  currentExpenses = [],
  previousExpenses = [],
  historyExpenses = [],
  monthExpenses = [],
  budgets = [],
  period = 'month',
  referenceDate = new Date(),
}) => {
  const ranges = resolvePeriodRanges(period, referenceDate);

  const totalSpent = currentExpenses.reduce((sum, e) => sum + (e.sharePaise || 0), 0);
  const previousPeriodSpent = previousExpenses.reduce(
    (sum, e) => sum + (e.sharePaise || 0),
    0
  );
  const absoluteDifference = totalSpent - previousPeriodSpent;
  const percentageChange = calculatePercentageChange(totalSpent, previousPeriodSpent);
  const averageDailySpending = Math.round(totalSpent / Math.max(1, ranges.elapsedDays));

  const categoryBreakdown = computeCategoryBreakdown(
    currentExpenses,
    previousExpenses,
    totalSpent
  );

  const highestCategory =
    categoryBreakdown.length > 0 && categoryBreakdown[0].amount > 0
      ? categoryBreakdown[0]
      : null;

  const { dailyTrend, highestSpendingDay } = computeDailyTrend(
    currentExpenses,
    ranges.currentStart,
    ranges.currentEnd
  );

  const unusualExpenses = detectUnusualExpenses(currentExpenses, historyExpenses);

  const budgetPrediction = computeBudgetPrediction({
    budgets,
    monthExpenses,
    referenceDate,
  });

  const hasData = currentExpenses.length > 0 || previousExpenses.length > 0;
  const isPreliminary = historyExpenses.length < 5;

  return {
    period: ranges.period,
    periodLabel: ranges.label,
    previousPeriodLabel: ranges.previousLabel,
    dateRange: {
      start: formatDateISO(ranges.currentStart),
      end: formatDateISO(ranges.currentEnd),
      previousStart: formatDateISO(ranges.previousStart),
      previousEnd: formatDateISO(ranges.previousEnd),
    },
    metricBasis: 'user_share',
    metricExplanation:
      'Personal spending counts only your assigned share of each shared expense, not the full group bill.',
    totalSpent,
    previousPeriodSpent,
    absoluteDifference,
    percentageChange,
    isNewSpending: previousPeriodSpent === 0 && totalSpent > 0,
    expenseCount: currentExpenses.length,
    averageDailySpending,
    highestCategory,
    highestSpendingDay,
    categoryBreakdown,
    dailyTrend,
    unusualExpenses,
    budgetPrediction,
    dataSufficiency: {
      hasData,
      isPreliminary,
      currentExpenseCount: currentExpenses.length,
      historyExpenseCount: historyExpenses.length,
      message: !hasData
        ? 'No shared expenses recorded in this period yet. Add expenses to unlock personalized trends.'
        : isPreliminary
          ? 'Insights are preliminary because you have limited expense history so far.'
          : null,
    },
  };
};
