import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertGroupMembershipForExpense,
  calculateEqualShares,
  calculateExactShares,
  calculatePercentageShares,
  calculateRatioShares,
  computeSplits,
  normalizeSplitType,
  parsePercentageToBps,
} from '../utils/splitCalculator.js';
import { calculateGroupBalances } from '../utils/settlementCalculator.js';
import { calculateBudgetUsage } from '../services/budgetSummaryService.js';

const sumShares = (shares) => shares.reduce((acc, item) => acc + item.share, 0);

describe('Splitly Expense Splitting Engine (integer paise)', () => {
  describe('Equal splitting', () => {
    it('splits ₹1,000 (100000 paise) equally among 3 people with deterministic remainder', () => {
      const shares = calculateEqualShares(100000, ['u1', 'u2', 'u3']);
      assert.deepEqual(shares, [
        { user: 'u1', share: 33334 },
        { user: 'u2', share: 33333 },
        { user: 'u3', share: 33333 },
      ]);
      assert.equal(sumShares(shares), 100000);
    });

    it('splits ₹1.01 (101 paise) among 4 people accurately', () => {
      const shares = calculateEqualShares(101, ['u1', 'u2', 'u3', 'u4']);
      assert.deepEqual(
        shares.map((s) => s.share),
        [26, 25, 25, 25]
      );
      assert.equal(sumShares(shares), 101);
    });

    it('splits single participant with full amount', () => {
      const shares = calculateEqualShares(50000, ['u1']);
      assert.deepEqual(shares, [{ user: 'u1', share: 50000 }]);
    });

    it('rejects duplicate participants', () => {
      assert.throws(
        () => calculateEqualShares(10000, ['u1', 'u1']),
        /Duplicate participants/
      );
    });

    it('rejects non-positive or non-integer amounts', () => {
      assert.throws(() => calculateEqualShares(0, ['u1']), /positive integer/);
      assert.throws(() => calculateEqualShares(-500, ['u1']), /positive integer/);
      assert.throws(() => calculateEqualShares(100.5, ['u1']), /positive integer/);
    });
  });

  describe('Percentage splitting', () => {
    it('splits ₹1,000 (100000 paise) by 50%, 30%, 20%', () => {
      const shares = calculatePercentageShares(100000, [
        { user: 'u1', percentage: 50 },
        { user: 'u2', percentage: 30 },
        { user: 'u3', percentage: 20 },
      ]);
      assert.deepEqual(shares, [
        { user: 'u1', share: 50000, percentageBps: 5000 },
        { user: 'u2', share: 30000, percentageBps: 3000 },
        { user: 'u3', share: 20000, percentageBps: 2000 },
      ]);
      assert.equal(sumShares(shares), 100000);
    });

    it('handles fractional percentages (33.33%, 33.33%, 33.34%) with zero float drift', () => {
      const shares = calculatePercentageShares(100000, [
        { user: 'u1', percentage: '33.33' },
        { user: 'u2', percentage: '33.33' },
        { user: 'u3', percentage: '33.34' },
      ]);
      assert.deepEqual(shares, [
        { user: 'u1', share: 33330, percentageBps: 3333 },
        { user: 'u2', share: 33330, percentageBps: 3333 },
        { user: 'u3', share: 33340, percentageBps: 3334 },
      ]);
      assert.equal(sumShares(shares), 100000);
    });

    it('distributes rounding remainders deterministically via largest remainder method', () => {
      // 100 paise split 33.33 / 33.33 / 33.34 -> 33.33, 33.33, 33.34 -> floor 33,33,33 rem .33,.33,.34 -> +1 to u3
      const shares = calculatePercentageShares(100, [
        { user: 'u1', percentage: 33.33 },
        { user: 'u2', percentage: 33.33 },
        { user: 'u3', percentage: 33.34 },
      ]);
      assert.deepEqual(
        shares.map((s) => s.share),
        [33, 33, 34]
      );
      assert.equal(sumShares(shares), 100);
    });

    it('rejects percentages not summing to 100%', () => {
      assert.throws(
        () =>
          calculatePercentageShares(100000, [
            { user: 'u1', percentage: 50 },
            { user: 'u2', percentage: 40 },
          ]),
        /add up to exactly 100%/
      );

      assert.throws(
        () =>
          calculatePercentageShares(100000, [
            { user: 'u1', percentage: 60 },
            { user: 'u2', percentage: 50 },
          ]),
        /add up to exactly 100%/
      );
    });

    it('rejects negative, >100, or >2-decimal percentages', () => {
      assert.throws(() => parsePercentageToBps(-10), /cannot be negative/);
      assert.throws(() => parsePercentageToBps(101), /cannot exceed 100%/);
      assert.throws(() => parsePercentageToBps('33.333'), /at most 2 decimal places/);
      assert.throws(() => parsePercentageToBps('abc'), /Invalid percentage/);
    });

    it('allows 0% participant when others sum to 100%', () => {
      const shares = calculatePercentageShares(100000, [
        { user: 'u1', percentage: 0 },
        { user: 'u2', percentage: 100 },
      ]);
      assert.deepEqual(
        shares.map((s) => s.share),
        [0, 100000]
      );
    });
  });

  describe('Unequal and custom splitting', () => {
    it('splits ₹1,000 (100000 paise) with custom shares of ₹200, ₹300, and ₹500', () => {
      const shares = computeSplits({
        splitType: 'custom',
        amountPaise: 100000,
        participants: [
          { user: 'u1', share: 20000 },
          { user: 'u2', share: 30000 },
          { user: 'u3', share: 50000 },
        ],
      });
      assert.deepEqual(shares, [
        { user: 'u1', share: 20000 },
        { user: 'u2', share: 30000 },
        { user: 'u3', share: 50000 },
      ]);
      assert.equal(sumShares(shares), 100000);
    });

    it('normalizes legacy "exact" alias to "unequal"', () => {
      assert.equal(normalizeSplitType('exact'), 'unequal');
      const shares = computeSplits({
        splitType: 'exact',
        amountPaise: 10000,
        participants: [
          { user: 'u1', share: 4000 },
          { user: 'u2', share: 6000 },
        ],
      });
      assert.equal(sumShares(shares), 10000);
    });

    it('rejects negative shares', () => {
      assert.throws(
        () =>
          calculateExactShares(10000, [
            { user: 'u1', share: -1000 },
            { user: 'u2', share: 11000 },
          ]),
        /cannot be negative/
      );
    });

    it('rejects non-integer shares', () => {
      assert.throws(
        () =>
          calculateExactShares(10000, [
            { user: 'u1', share: 5000.5 },
            { user: 'u2', share: 4999.5 },
          ]),
        /integer in paise/
      );
    });

    it('rejects shares that do not sum to expense total', () => {
      assert.throws(
        () =>
          calculateExactShares(100000, [
            { user: 'u1', share: 20000 },
            { user: 'u2', share: 30000 },
          ]),
        /50000 paise short/
      );
      assert.throws(
        () =>
          calculateExactShares(100000, [
            { user: 'u1', share: 60000 },
            { user: 'u2', share: 60000 },
          ]),
        /20000 paise over/
      );
    });
  });

  describe('Shares (ratio) splitting', () => {
    it('splits ₹1,000 (100000 paise) by 2:1:1 shares', () => {
      const shares = computeSplits({
        splitType: 'shares',
        amountPaise: 100000,
        participants: [
          { user: 'u1', sharesCount: 2 },
          { user: 'u2', sharesCount: 1 },
          { user: 'u3', sharesCount: 1 },
        ],
      });

      assert.deepEqual(shares, [
        { user: 'u1', share: 50000, sharesCount: 2 },
        { user: 'u2', share: 25000, sharesCount: 1 },
        { user: 'u3', share: 25000, sharesCount: 1 },
      ]);
      assert.equal(sumShares(shares), 100000);
    });

    it('distributes leftover paise deterministically on 1:1:1 and 3:2:1 ratios', () => {
      const evenRatio = calculateRatioShares(10000, [
        { user: 'u1', sharesCount: 1 },
        { user: 'u2', sharesCount: 1 },
        { user: 'u3', sharesCount: 1 },
      ]);
      assert.deepEqual(evenRatio, [
        { user: 'u1', share: 3334, sharesCount: 1 },
        { user: 'u2', share: 3333, sharesCount: 1 },
        { user: 'u3', share: 3333, sharesCount: 1 },
      ]);
      assert.equal(sumShares(evenRatio), 10000);

      const unevenRatio = calculateRatioShares(10001, [
        { user: 'u1', sharesCount: 3 },
        { user: 'u2', sharesCount: 2 },
        { user: 'u3', sharesCount: 1 },
      ]);
      assert.equal(sumShares(unevenRatio), 10001);
      assert.deepEqual(
        unevenRatio,
        calculateRatioShares(10001, [
          { user: 'u1', sharesCount: 3 },
          { user: 'u2', sharesCount: 2 },
          { user: 'u3', sharesCount: 1 },
        ])
      );
    });

    it('rejects zero, negative, non-integer, or missing share counts', () => {
      assert.throws(
        () => calculateRatioShares(10000, [{ user: 'u1', sharesCount: 0 }]),
        /positive integer/
      );
      assert.throws(
        () => calculateRatioShares(10000, [{ user: 'u1', sharesCount: -2 }]),
        /positive integer/
      );
      assert.throws(
        () => calculateRatioShares(10000, [{ user: 'u1', sharesCount: 1.5 }]),
        /positive integer/
      );
      assert.throws(
        () => calculateRatioShares(10000, [{ user: 'u1', sharesCount: 'abc' }]),
        /whole numbers/
      );
      assert.throws(
        () => calculateRatioShares(10000, [{ user: 'u1' }]),
        /positive share count/
      );
    });

    it('integrates saved shares and legacy expenses into balances and monthly budget', () => {
      const shares = computeSplits({
        splitType: 'shares',
        amountPaise: 10000,
        participants: [
          { user: 'u1', sharesCount: 3 },
          { user: 'u2', sharesCount: 1 },
        ],
      });

      const balances = calculateGroupBalances({
        members: [{ _id: 'u1', name: 'A' }, { _id: 'u2', name: 'B' }],
        expenses: [
          { amount: 10000, paidBy: 'u1', participants: shares },
          // Legacy custom expense without sharesCount or percentageBps
          {
            amount: 5000,
            paidBy: 'u2',
            participants: [
              { user: 'u1', share: 2000 },
              { user: 'u2', share: 3000 },
            ],
          },
        ],
        settlements: [],
      });

      const netSum = balances.reduce((s, b) => s + b.netBalance, 0);
      assert.equal(netSum, 0);
      const u1 = balances.find((b) => b.userId === 'u1');
      assert.equal(u1.totalShare, 9500);
      assert.equal(u1.totalPaid, 10000);
      assert.equal(u1.netBalance, 500);

      const budget = calculateBudgetUsage({
        budgets: [{ id: 'b1', category: 'overall', monthlyLimit: 20000 }],
        userShareExpenses: [
          { date: '2026-12-10T00:00:00Z', category: 'food', sharePaise: shares[0].share },
        ],
        referenceDate: new Date('2026-12-15T10:00:00Z'),
      });
      assert.equal(budget.overall.spent, 7500);
      assert.equal(budget.overall.remaining, 12500);
    });
  });

  describe('Group membership validation', () => {
    const group = { members: ['u1', 'u2', 'u3'] };

    it('accepts valid group payer and participants', () => {
      assert.doesNotThrow(() =>
        assertGroupMembershipForExpense(group, 'u1', [{ user: 'u1' }, { user: 'u2' }])
      );
    });

    it('rejects payer outside the group', () => {
      assert.throws(
        () => assertGroupMembershipForExpense(group, 'outsider', [{ user: 'u1' }]),
        /payer must be a member/
      );
    });

    it('rejects participant outside the group', () => {
      assert.throws(
        () =>
          assertGroupMembershipForExpense(group, 'u1', [
            { user: 'u1' },
            { user: 'outsider' },
          ]),
        /All participants must be members/
      );
    });
  });
});
