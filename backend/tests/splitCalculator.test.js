import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertGroupMembershipForExpense,
  calculateEqualShares,
  calculateExactShares,
  calculatePercentageShares,
  computeSplits,
  normalizeSplitType,
  parsePercentageToBps,
} from '../utils/splitCalculator.js';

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
