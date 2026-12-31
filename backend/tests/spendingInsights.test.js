import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeUserSpending,
  calculatePercentageChange,
  computeBudgetPrediction,
  computeCategoryBreakdown,
  detectUnusualExpenses,
  resolvePeriodRanges,
} from '../services/analyticsService.js';
import {
  generateSpendingInsightsWithGemini,
  validateAIInsightsOutput,
} from '../services/geminiInsightsService.js';
import { createSpendingInsightsHandler } from '../controllers/spendingInsightsController.js';
import { protect } from '../middleware/authMiddleware.js';

const REF_DATE = new Date('2026-12-23T12:00:00.000Z'); // Dec 23, 2026 (23 elapsed, 8 remaining)

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

describe('Spending Insights AI Engine', () => {
  it('1. calculates monthly spending and percentage change accurately', () => {
    assert.equal(calculatePercentageChange(540000, 400000), 35);
    assert.equal(calculatePercentageChange(1850000, 1420000), 30.28);
    assert.equal(calculatePercentageChange(300000, 400000), -25);
  });

  it('2. handles zero previous-period spending without divide-by-zero', () => {
    assert.equal(calculatePercentageChange(500000, 0), null);
    assert.equal(calculatePercentageChange(0, 0), null);

    const breakdown = computeCategoryBreakdown(
      [{ category: 'food', sharePaise: 200000 }],
      [],
      200000
    );
    assert.equal(breakdown[0].percentageChange, null);
    assert.equal(breakdown[0].isNewSpending, true);
  });

  it('3. aggregates categories and counts personal share (not full group bill)', () => {
    const result = analyzeUserSpending({
      currentExpenses: [
        {
          id: 'e1',
          description: 'Group Dinner',
          category: 'food',
          date: '2026-12-10',
          totalAmountPaise: 400000, // ₹4,000 full group bill
          sharePaise: 100000, // ₹1,000 user share
        },
        {
          id: 'e2',
          description: 'Cab',
          category: 'travel',
          date: '2026-12-12',
          totalAmountPaise: 120000,
          sharePaise: 60000,
        },
      ],
      previousExpenses: [],
      historyExpenses: [],
      monthExpenses: [],
      budgets: [],
      period: 'month',
      referenceDate: REF_DATE,
    });

    assert.equal(result.totalSpent, 160000);
    assert.equal(result.metricBasis, 'user_share');
    assert.equal(result.categoryBreakdown[0].category, 'food');
    assert.equal(result.categoryBreakdown[0].amount, 100000);
    assert.equal(result.categoryBreakdown[0].percentageOfTotal, 62.5);
  });

  it('4. detects statistically unusual expenses with clear explanation', () => {
    const history = [
      { id: 'h1', description: 'Lunch', category: 'food', date: '2026-10-05', sharePaise: 65000 },
      { id: 'h2', description: 'Dinner', category: 'food', date: '2026-10-12', sharePaise: 70000 },
      { id: 'h3', description: 'Cafe', category: 'food', date: '2026-11-02', sharePaise: 75000 },
      { id: 'h4', description: 'Lunch', category: 'food', date: '2026-11-18', sharePaise: 68000 },
      { id: 'h5', description: 'Fancy Dinner', category: 'food', date: '2026-12-20', sharePaise: 500000 },
    ];
    const current = [
      { id: 'h5', description: 'Fancy Dinner', category: 'food', date: '2026-12-20', sharePaise: 500000 },
    ];

    const outliers = detectUnusualExpenses(current, history);
    assert.equal(outliers.length, 1);
    assert.equal(outliers[0].expenseId, 'h5');
    assert.equal(outliers[0].severity, 'high');
    assert.match(outliers[0].reason, /typical food median/i);
  });

  it('5. predicts budget overrun accurately from elapsed/remaining days', () => {
    const prediction = computeBudgetPrediction({
      budgets: [{ id: 'b1', category: 'overall', monthlyLimit: 800000 }], // ₹8,000
      monthExpenses: [{ sharePaise: 650000, category: 'food' }], // ₹6,500 over 23 days
      referenceDate: REF_DATE,
    });

    assert.equal(prediction.hasBudget, true);
    assert.equal(prediction.overall.remaining, 150000);
    assert.equal(prediction.overall.daysElapsed, 23);
    assert.equal(prediction.overall.daysRemaining, 8);
    assert.ok(prediction.overall.predictedMonthEnd > 800000);
    assert.equal(prediction.overall.isLikelyToExceed, true);
    assert.equal(prediction.overall.status, 'likely_to_exceed');
  });

  it('6. resolves date boundaries for 7d, 30d, 90d, and month', () => {
    const monthRange = resolvePeriodRanges('month', REF_DATE);
    assert.equal(monthRange.label, 'December 2026');
    assert.equal(monthRange.previousLabel, 'November 2026');
    assert.equal(monthRange.elapsedDays, 23);
    assert.equal(monthRange.daysRemaining, 8);

    const sevenDay = resolvePeriodRanges('7d', REF_DATE);
    assert.equal(sevenDay.elapsedDays, 7);

    assert.throws(() => resolvePeriodRanges('invalid_period', REF_DATE), /Invalid period/i);
  });

  it('7. validates AI response schema and caps unsafe values', () => {
    const valid = validateAIInsightsOutput({
      summary: 'Your spending rose this month.',
      insights: [
        {
          title: 'Food increased',
          description: 'Up 35% vs last month.',
          category: 'food',
          severity: 'medium',
          type: 'trend',
        },
        {
          title: 'Bad category test',
          description: 'Still normalized safely.',
          category: 'made_up_cat',
          severity: 'extreme',
          type: 'unknown',
        },
      ],
      suggestions: ['Set a weekly dining limit.'],
    });

    assert.equal(valid.insights.length, 2);
    assert.equal(valid.insights[1].category, 'overall');
    assert.equal(valid.insights[1].severity, 'low');
    assert.equal(valid.insights[1].type, 'trend');
  });

  it('8. gracefully falls back when Gemini fails or returns malformed JSON', async () => {
    const analytics = analyzeUserSpending({
      currentExpenses: [
        { id: 'e1', description: 'Dinner', category: 'food', date: '2026-12-10', sharePaise: 100000 },
      ],
      previousExpenses: [],
      historyExpenses: [],
      monthExpenses: [],
      budgets: [],
      period: 'month',
      referenceDate: REF_DATE,
    });

    const failed = await generateSpendingInsightsWithGemini({
      analytics,
      apiKey: 'test-key',
      fetchImpl: async () => ({ ok: false, status: 500 }),
    });
    assert.equal(failed.aiStatus, 'unavailable');
    assert.deepEqual(failed.insights, []);

    const malformed = await generateSpendingInsightsWithGemini({
      analytics,
      apiKey: 'test-key',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: '{bad json' }] } }],
        }),
      }),
    });
    assert.equal(malformed.aiStatus, 'unavailable');
  });

  it('9. controller isolates user data, handles empty history, and merges mocked AI output', async () => {
    let queriedUserId = null;
    const handler = createSpendingInsightsHandler({
      now: () => REF_DATE,
      fetchExpenses: async (userId) => {
        queriedUserId = userId;
        return [
          {
            id: 'e1',
            description: 'Groceries',
            category: 'groceries',
            date: '2026-12-15',
            totalAmountPaise: 300000,
            sharePaise: 150000,
          },
        ];
      },
      fetchBudgets: async () => [],
      generateInsights: async () => ({
        aiStatus: 'generated',
        aiSummary: 'Light spending so far this month.',
        insights: [
          {
            title: 'Groceries lead spending',
            description: 'Groceries account for 100% of your share.',
            category: 'groceries',
            severity: 'low',
            type: 'highlight',
          },
        ],
        suggestions: ['Keep tracking shared bills to unlock trend comparisons.'],
      }),
    });

    const req = { userId: '64f000000000000000000001', query: { period: 'month' } };
    const res = createMockRes();
    await handler(req, res);

    assert.equal(queriedUserId, '64f000000000000000000001');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.totalSpent, 150000);
    assert.equal(res.body.data.aiStatus, 'generated');
    assert.equal(res.body.data.dataSufficiency.isPreliminary, true);

    // Empty history case
    const emptyHandler = createSpendingInsightsHandler({
      now: () => REF_DATE,
      fetchExpenses: async () => [],
      fetchBudgets: async () => [],
    });
    const emptyRes = createMockRes();
    await emptyHandler(req, emptyRes);
    assert.equal(emptyRes.body.data.totalSpent, 0);
    assert.equal(emptyRes.body.data.dataSufficiency.hasData, false);
    assert.equal(emptyRes.body.data.aiStatus, 'skipped_no_data');
  });

  it('10. rejects unauthorized requests without Bearer token', async () => {
    await assert.rejects(
      () => protect({ headers: {} }, {}, () => {}),
      /Authentication required/i
    );
  });
});
