import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBudgetUsage,
  getKolkataMonthRange,
} from '../services/budgetSummaryService.js';
import { parsePositivePaise } from '../controllers/budgetController.js';
import { validateUpdateProfileInput } from '../validators/authValidators.js';

describe('Monthly Budget Summary (Asia/Kolkata)', () => {
  it('computes exact IST month boundaries including Dec -> Jan rollover', () => {
    const decRef = new Date('2026-12-15T10:00:00Z');
    const decRange = getKolkataMonthRange(decRef);

    assert.equal(decRange.monthLabel, 'December 2026');
    // 2026-12-01 00:00:00 IST == 2026-11-30 18:30:00.000 UTC
    assert.equal(decRange.start.toISOString(), '2026-11-30T18:30:00.000Z');
    // 2026-12-31 23:59:59.999 IST == 2026-12-31 18:29:59.999 UTC
    assert.equal(decRange.end.toISOString(), '2026-12-31T18:29:59.999Z');

    // Rollover: 2026-12-31 18:30:00Z is already 2027-01-01 00:00:00 IST
    const janRange = getKolkataMonthRange(new Date('2026-12-31T18:30:00.000Z'));
    assert.equal(janRange.monthLabel, 'January 2027');
    assert.equal(janRange.start.toISOString(), '2026-12-31T18:30:00.000Z');
    assert.equal(janRange.end.toISOString(), '2027-01-31T18:29:59.999Z');
  });

  it('includes expenses at IST month start/end and excludes out-of-month expenses', () => {
    const budgets = [{ id: 'b1', category: 'overall', monthlyLimit: 100000 }];
    const expenses = [
      // 1 second before Dec 1 IST -> EXCLUDED
      { date: '2026-11-30T18:29:59.999Z', category: 'food', sharePaise: 50000 },
      // Exact start of Dec 1 IST -> INCLUDED
      { date: '2026-11-30T18:30:00.000Z', category: 'food', sharePaise: 10000 },
      // Exact end of Dec 31 IST -> INCLUDED
      { date: '2026-12-31T18:29:59.999Z', category: 'travel', sharePaise: 20000 },
      // Exact start of Jan 1 IST -> EXCLUDED
      { date: '2026-12-31T18:30:00.000Z', category: 'travel', sharePaise: 40000 },
    ];

    const result = calculateBudgetUsage({
      budgets,
      userShareExpenses: expenses,
      referenceDate: new Date('2026-12-15T10:00:00Z'),
    });

    assert.equal(result.totalSpent, 30000);
    assert.equal(result.overall.spent, 30000);
    assert.equal(result.overall.remaining, 70000);
    assert.equal(result.overall.percentageUsed, 30);
    assert.equal(result.overall.status, 'ok');
  });

  it('counts only user sharePaise and ignores group totals, paid amounts, and settlements', () => {
    const budgets = [{ id: 'b1', category: 'overall', monthlyLimit: 100000 }];
    const expenses = [
      {
        date: '2026-12-10T12:00:00Z',
        category: 'food',
        sharePaise: 25000, // User's share is ₹250
        totalAmountPaise: 100000, // Group total ₹1,000 must be ignored
        paidAmountPaise: 100000, // Paid ₹1,000 must be ignored
      },
      {
        date: '2026-12-12T12:00:00Z',
        type: 'settlement',
        category: 'other',
        sharePaise: 50000, // Settlement must be ignored
      },
    ];

    const result = calculateBudgetUsage({
      budgets,
      userShareExpenses: expenses,
      referenceDate: new Date('2026-12-15T10:00:00Z'),
    });

    assert.equal(result.totalSpent, 25000);
    assert.equal(result.overall.spent, 25000);
    assert.equal(result.overall.remaining, 75000);
  });

  it('flags warning at 80% and over at 100% or more', () => {
    const ref = new Date('2026-12-15T10:00:00Z');
    const budgets = [{ id: 'b1', category: 'overall', monthlyLimit: 100000 }];

    const warn = calculateBudgetUsage({
      budgets,
      userShareExpenses: [{ date: '2026-12-05T00:00:00Z', category: 'food', sharePaise: 80000 }],
      referenceDate: ref,
    });
    assert.equal(warn.overall.status, 'warning');
    assert.equal(warn.overall.percentageUsed, 80);
    assert.equal(warn.overall.remaining, 20000);

    const exact = calculateBudgetUsage({
      budgets,
      userShareExpenses: [{ date: '2026-12-05T00:00:00Z', category: 'food', sharePaise: 100000 }],
      referenceDate: ref,
    });
    assert.equal(exact.overall.status, 'over');
    assert.equal(exact.overall.remaining, 0);

    const over = calculateBudgetUsage({
      budgets,
      userShareExpenses: [{ date: '2026-12-05T00:00:00Z', category: 'food', sharePaise: 125000 }],
      referenceDate: ref,
    });
    assert.equal(over.overall.status, 'over');
    assert.equal(over.overall.percentageUsed, 125);
    assert.equal(over.overall.remaining, -25000);
  });

  it('returns per-category usage only for configured category limits and handles no budget', () => {
    const ref = new Date('2026-12-15T10:00:00Z');
    const expenses = [
      { date: '2026-12-05T00:00:00Z', category: 'food', sharePaise: 45000 },
      { date: '2026-12-06T00:00:00Z', category: 'travel', sharePaise: 30000 },
    ];

    const none = calculateBudgetUsage({ budgets: [], userShareExpenses: expenses, referenceDate: ref });
    assert.equal(none.overall, null);
    assert.equal(none.categories.length, 0);
    assert.equal(none.totalSpent, 75000);

    const withCat = calculateBudgetUsage({
      budgets: [{ id: 'c1', category: 'food', monthlyLimit: 50000 }],
      userShareExpenses: expenses,
      referenceDate: ref,
    });
    assert.equal(withCat.overall, null);
    assert.equal(withCat.categories.length, 1);
    assert.equal(withCat.categories[0].category, 'food');
    assert.equal(withCat.categories[0].spent, 45000);
    assert.equal(withCat.categories[0].status, 'warning');
  });

  it('rejects negative, zero, float, and non-numeric budget values', () => {
    assert.equal(parsePositivePaise(-100), null);
    assert.equal(parsePositivePaise(0), null);
    assert.equal(parsePositivePaise(10.5), null);
    assert.equal(parsePositivePaise('abc'), null);
    assert.equal(parsePositivePaise('-500'), null);
    assert.equal(parsePositivePaise('100.5'), null);
    assert.equal(parsePositivePaise(''), null);
    assert.equal(parsePositivePaise(null), null);
    assert.equal(parsePositivePaise(undefined), null);
    assert.equal(parsePositivePaise(true), null);
    assert.equal(parsePositivePaise({}), null);
    assert.equal(parsePositivePaise(150000), 150000);
    assert.equal(parsePositivePaise('150000'), 150000);
  });

  it('validates profile update input cleanly and supports optional upiId', () => {
    const ok = validateUpdateProfileInput({ name: 'Pooja S', upiId: 'pooja@okaxis' });
    assert.equal(ok.isValid, true);
    assert.deepEqual(ok.sanitized, { name: 'Pooja S', upiId: 'pooja@okaxis' });

    const clearUpi = validateUpdateProfileInput({ upiId: '' });
    assert.equal(clearUpi.isValid, true);
    assert.deepEqual(clearUpi.sanitized, { upiId: null });

    const badName = validateUpdateProfileInput({ name: 'A' });
    assert.equal(badName.isValid, false);

    const badUpi = validateUpdateProfileInput({ upiId: 12345 });
    assert.equal(badUpi.isValid, false);
  });
});
