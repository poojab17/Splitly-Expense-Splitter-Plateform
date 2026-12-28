import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateGroupBalances,
  computeSettlementSummary,
  simplifyDebts,
  validateSettlementAgainstBalances,
} from '../utils/settlementCalculator.js';

describe('Splitly Settlement Engine (integer paise)', () => {
  it('solves the classic example: Pooja +₹1,000, Rahul -₹600, Ananya -₹400', () => {
    const suggested = simplifyDebts([
      { userId: 'pooja', user: { id: 'pooja', name: 'Pooja' }, netBalance: 100000 },
      { userId: 'rahul', user: { id: 'rahul', name: 'Rahul' }, netBalance: -60000 },
      { userId: 'ananya', user: { id: 'ananya', name: 'Ananya' }, netBalance: -40000 },
    ]);

    assert.deepEqual(
      suggested.map((tx) => ({
        from: tx.fromUserId,
        to: tx.toUserId,
        amount: tx.amount,
      })),
      [
        { from: 'rahul', to: 'pooja', amount: 60000 },
        { from: 'ananya', to: 'pooja', amount: 40000 },
      ]
    );
  });

  it('calculates paid, share, net balance, creditors, and debtors from expenses', () => {
    const summary = computeSettlementSummary({
      members: [
        { id: 'pooja', name: 'Pooja' },
        { id: 'rahul', name: 'Rahul' },
        { id: 'ananya', name: 'Ananya' },
      ],
      expenses: [
        {
          amount: 100000,
          paidBy: 'pooja',
          participants: [
            { user: 'rahul', share: 60000 },
            { user: 'ananya', share: 40000 },
          ],
        },
      ],
      settlements: [],
    });

    assert.equal(summary.isBalanced, true);
    assert.equal(summary.isAllSettled, false);
    assert.equal(summary.totalOutstandingPaise, 100000);
    assert.equal(summary.creditors.length, 1);
    assert.equal(summary.creditors[0].userId, 'pooja');
    assert.equal(summary.creditors[0].netBalance, 100000);
    assert.equal(summary.debtors.length, 2);
    assert.equal(summary.suggestedSettlements.length, 2);
  });

  it('updates balances and suggested settlements after partial and full settlements', () => {
    const members = [
      { id: 'pooja', name: 'Pooja' },
      { id: 'rahul', name: 'Rahul' },
      { id: 'ananya', name: 'Ananya' },
    ];
    const expenses = [
      {
        amount: 100000,
        paidBy: 'pooja',
        participants: [
          { user: 'rahul', share: 60000 },
          { user: 'ananya', share: 40000 },
        ],
      },
    ];

    const afterRahul = computeSettlementSummary({
      members,
      expenses,
      settlements: [{ fromUser: 'rahul', toUser: 'pooja', amount: 60000 }],
    });
    assert.equal(afterRahul.totalOutstandingPaise, 40000);
    assert.deepEqual(
      afterRahul.suggestedSettlements.map((t) => ({
        from: t.fromUserId,
        to: t.toUserId,
        amount: t.amount,
      })),
      [{ from: 'ananya', to: 'pooja', amount: 40000 }]
    );

    const afterAll = computeSettlementSummary({
      members,
      expenses,
      settlements: [
        { fromUser: 'rahul', toUser: 'pooja', amount: 60000 },
        { fromUser: 'ananya', toUser: 'pooja', amount: 40000 },
      ],
    });
    assert.equal(afterAll.isAllSettled, true);
    assert.equal(afterAll.suggestedSettlements.length, 0);
  });

  it('handles rounding remainders cleanly and keeps zero-sum invariant', () => {
    const balances = calculateGroupBalances({
      members: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      expenses: [
        {
          amount: 100000,
          paidBy: 'a',
          participants: [
            { user: 'a', share: 33334 },
            { user: 'b', share: 33333 },
            { user: 'c', share: 33333 },
          ],
        },
      ],
      settlements: [],
    });

    const netSum = balances.reduce((sum, b) => sum + b.netBalance, 0);
    assert.equal(netSum, 0);
    assert.equal(balances.find((b) => b.userId === 'a').netBalance, 66666);
    assert.equal(balances.find((b) => b.userId === 'b').netBalance, -33333);
    assert.equal(balances.find((b) => b.userId === 'c').netBalance, -33333);
  });

  it('minimizes transactions in a multi-creditor, multi-debtor chain', () => {
    // Net: A +500, B +200, C -300, D -400 => 3 transactions max
    const suggested = simplifyDebts([
      { userId: 'a', netBalance: 50000 },
      { userId: 'b', netBalance: 20000 },
      { userId: 'c', netBalance: -30000 },
      { userId: 'd', netBalance: -40000 },
    ]);
    assert.ok(suggested.length <= 3);
    const totalSettled = suggested.reduce((sum, tx) => sum + tx.amount, 0);
    assert.equal(totalSettled, 70000);
  });

  it('prevents over-settling, self-settling, and settling wrong direction', () => {
    const balances = [
      { userId: 'pooja', netBalance: 100000 },
      { userId: 'rahul', netBalance: -60000 },
      { userId: 'ananya', netBalance: -40000 },
    ];

    assert.throws(
      () =>
        validateSettlementAgainstBalances({
          balances,
          fromUserId: 'rahul',
          toUserId: 'pooja',
          amountPaise: 60001,
        }),
      /exceeds the payer's outstanding debt/
    );

    assert.throws(
      () =>
        validateSettlementAgainstBalances({
          balances,
          fromUserId: 'pooja',
          toUserId: 'rahul',
          amountPaise: 10000,
        }),
      /does not owe any money/
    );

    assert.throws(
      () =>
        validateSettlementAgainstBalances({
          balances,
          fromUserId: 'rahul',
          toUserId: 'ananya',
          amountPaise: 10000,
        }),
      /is not owed any money/
    );

    assert.throws(
      () =>
        validateSettlementAgainstBalances({
          balances,
          fromUserId: 'rahul',
          toUserId: 'rahul',
          amountPaise: 1000,
        }),
      /cannot settle a balance with yourself/
    );
  });
});
