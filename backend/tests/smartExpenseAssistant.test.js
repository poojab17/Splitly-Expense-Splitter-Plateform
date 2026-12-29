import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildExpenseDraft } from '../services/expenseDraftService.js';
import { extractExpenseWithGemini } from '../services/geminiExpenseParser.js';
import { createParseExpenseHandler } from '../controllers/aiExpenseController.js';
import { protect } from '../middleware/authMiddleware.js';

const CURRENT_USER = {
  id: '64f000000000000000000001',
  name: 'Pooja Sharma',
  email: 'pooja@example.com',
  avatar: null,
};

const RAHUL = {
  id: '64f000000000000000000002',
  name: 'Rahul Verma',
  email: 'rahul@example.com',
  avatar: null,
};

const ANANYA = {
  id: '64f000000000000000000003',
  name: 'Ananya Rao',
  email: 'ananya@example.com',
  avatar: null,
};

const RAHUL_2 = {
  id: '64f000000000000000000004',
  name: 'Rahul Nair',
  email: 'rahul.nair@example.com',
  avatar: null,
};

const FLATMATES_GROUP = {
  id: '64a000000000000000000001',
  name: 'Flatmates',
  color: '#e7f7dc',
  illustration: 'mint',
  members: [CURRENT_USER, RAHUL, ANANYA],
};

const GOA_GROUP = {
  id: '64a000000000000000000002',
  name: 'Goa Trip',
  color: '#e3f0ff',
  illustration: 'blue',
  members: [CURRENT_USER, RAHUL, RAHUL_2, ANANYA],
};

const REF_DATE = new Date('2026-12-29T10:00:00.000Z');

const createMockRes = () => {
  const res = {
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
  };
  return res;
};

describe('Smart Expense Assistant (AI Parsing & Validation)', () => {
  it('1. handles simple equal split with current user as payer', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Dinner',
        amount: 2400,
        currency: 'INR',
        expenseDate: '2026-12-28',
        category: 'Food',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [
          { name: 'Current User', type: 'current_user' },
          { name: 'Rahul', type: 'group_member' },
          { name: 'Ananya', type: 'group_member' },
        ],
        splitType: 'equal',
        customShares: null,
        groupName: 'Flatmates',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP, GOA_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, false);
    assert.equal(result.draft.amount, 240000);
    assert.equal(result.draft.category, 'food');
    assert.equal(result.draft.paidBy, CURRENT_USER.id);
    assert.equal(result.draft.groupId, FLATMATES_GROUP.id);
    assert.deepEqual(
      result.draft.shares.map((s) => s.share),
      [80000, 80000, 80000]
    );
  });

  it('2. resolves another member as payer and handles all_members token', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Groceries',
        amount: 1200,
        currency: 'INR',
        expenseDate: '2026-12-29',
        category: 'groceries',
        paidBy: { name: 'Rahul', type: 'group_member' },
        participants: [{ name: 'All Members', type: 'all_members' }],
        splitType: 'equal',
        customShares: null,
        groupName: 'Flatmates',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, false);
    assert.equal(result.draft.paidBy, RAHUL.id);
    assert.equal(result.draft.participants.length, 3);
    assert.deepEqual(
      result.draft.shares.map((s) => s.share),
      [40000, 40000, 40000]
    );
  });

  it('3. preserves valid relative date resolved against backend reference date', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Coffee',
        amount: 300,
        currency: 'INR',
        expenseDate: '2026-12-28',
        category: 'coffee',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [
          { name: 'Current User', type: 'current_user' },
          { name: 'Rahul', type: 'group_member' },
        ],
        splitType: 'equal',
        customShares: null,
        groupName: 'Flatmates',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.draft.expenseDate, '2026-12-28');
    assert.equal(result.draft.category, 'food');
    assert.deepEqual(
      result.draft.shares.map((s) => s.share),
      [15000, 15000]
    );
  });

  it('4. requests clarification when payer is missing', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Dinner',
        amount: 2000,
        currency: 'INR',
        expenseDate: '2026-12-29',
        category: 'food',
        paidBy: null,
        participants: [],
        splitType: 'equal',
        customShares: null,
        groupName: 'Flatmates',
        needsClarification: true,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, true);
    assert.ok(result.clarificationQuestions.some((q) => /who paid/i.test(q)));
    assert.ok(result.clarificationQuestions.some((q) => /share/i.test(q)));
  });

  it('5. flags ambiguous member names when multiple Rahuls exist in group', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Dinner',
        amount: 3000,
        currency: 'INR',
        expenseDate: '2026-12-29',
        category: 'food',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [
          { name: 'Current User', type: 'current_user' },
          { name: 'Rahul', type: 'group_member' },
        ],
        splitType: 'equal',
        customShares: null,
        groupName: 'Goa Trip',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [GOA_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, true);
    assert.ok(result.ambiguousMatches.Rahul);
    assert.equal(result.ambiguousMatches.Rahul.length, 2);
    assert.ok(result.clarificationQuestions.some((q) => /multiple members named "Rahul"/i.test(q)));
  });

  it('6. rejects invalid (zero/negative) amounts', () => {
    const zeroResult = buildExpenseDraft({
      rawExtraction: {
        description: 'Snacks',
        amount: 0,
        currency: 'INR',
        expenseDate: '2026-12-29',
        category: 'food',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [{ name: 'Current User', type: 'current_user' }],
        splitType: 'equal',
        customShares: null,
        groupName: 'Flatmates',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(zeroResult.needsClarification, true);
    assert.ok(zeroResult.validationErrors.some((e) => /positive number/i.test(e)));
  });

  it('7. asks for clarification when group name is unknown', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Hotel',
        amount: 5000,
        currency: 'INR',
        expenseDate: '2026-12-29',
        category: 'travel',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [{ name: 'All Members', type: 'all_members' }],
        splitType: 'equal',
        customShares: null,
        groupName: 'Mystery Trip',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP, GOA_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, true);
    assert.ok(result.clarificationQuestions.some((q) => /couldn't find a group/i.test(q)));
  });

  it('8. deduplicates duplicate participants and notes assumption', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Lunch',
        amount: 900,
        currency: 'INR',
        expenseDate: '2026-12-29',
        category: 'food',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [
          { name: 'Current User', type: 'current_user' },
          { name: 'Rahul', type: 'group_member' },
          { name: 'Rahul', type: 'group_member' },
        ],
        splitType: 'equal',
        customShares: null,
        groupName: 'Flatmates',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, false);
    assert.equal(result.draft.participants.length, 2);
    assert.ok(result.assumptions.some((a) => /duplicate/i.test(a)));
    assert.deepEqual(
      result.draft.shares.map((s) => s.share),
      [45000, 45000]
    );
  });

  it('9. calculates unequal split with remainder ("I had the rest") accurately in paise', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Pizza',
        amount: 1800,
        currency: 'INR',
        expenseDate: '2026-12-28',
        category: 'food',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [
          { name: 'Rahul', type: 'group_member' },
          { name: 'Ananya', type: 'group_member' },
          { name: 'Current User', type: 'current_user' },
        ],
        splitType: 'unequal',
        customShares: [
          { name: 'Rahul', type: 'group_member', amount: 700, percentage: null, isRemainder: false },
          { name: 'Ananya', type: 'group_member', amount: 500, percentage: null, isRemainder: false },
          { name: 'Current User', type: 'current_user', amount: null, percentage: null, isRemainder: true },
        ],
        groupName: 'Flatmates',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, false);
    const shareByUser = Object.fromEntries(result.draft.shares.map((s) => [s.user, s.share]));
    assert.equal(shareByUser[RAHUL.id], 70000);
    assert.equal(shareByUser[ANANYA.id], 50000);
    assert.equal(shareByUser[CURRENT_USER.id], 60000);
  });

  it('10. rejects invalid custom shares whose sum does not match total', () => {
    const result = buildExpenseDraft({
      rawExtraction: {
        description: 'Pizza',
        amount: 1800,
        currency: 'INR',
        expenseDate: '2026-12-28',
        category: 'food',
        paidBy: { name: 'Current User', type: 'current_user' },
        participants: [
          { name: 'Rahul', type: 'group_member' },
          { name: 'Ananya', type: 'group_member' },
        ],
        splitType: 'unequal',
        customShares: [
          { name: 'Rahul', type: 'group_member', amount: 700, percentage: null, isRemainder: false },
          { name: 'Ananya', type: 'group_member', amount: 500, percentage: null, isRemainder: false },
        ],
        groupName: 'Flatmates',
        needsClarification: false,
        clarificationQuestions: [],
        assumptions: [],
      },
      currentUser: CURRENT_USER,
      groups: [FLATMATES_GROUP],
      referenceDate: REF_DATE,
    });

    assert.equal(result.needsClarification, true);
    assert.ok(result.validationErrors.some((e) => /sum exactly/i.test(e)));
  });

  it('11. handles Gemini API failure cleanly', async () => {
    await assert.rejects(
      () =>
        extractExpenseWithGemini({
          input: 'I paid 500 for lunch',
          currentUser: CURRENT_USER,
          groups: [FLATMATES_GROUP],
          apiKey: 'test-key',
          fetchImpl: async () => ({
            ok: false,
            status: 500,
          }),
        }),
      /AI assistant failed/i
    );
  });

  it('12. handles malformed AI JSON output cleanly', async () => {
    await assert.rejects(
      () =>
        extractExpenseWithGemini({
          input: 'I paid 500 for lunch',
          currentUser: CURRENT_USER,
          groups: [FLATMATES_GROUP],
          apiKey: 'test-key',
          fetchImpl: async () => ({
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  content: {
                    parts: [{ text: '{not valid json' }],
                  },
                },
              ],
            }),
          }),
        }),
      /malformed expense data/i
    );
  });

  it('13. rejects unauthorized requests missing Bearer token', async () => {
    await assert.rejects(
      () => protect({ headers: {} }, {}, () => {}),
      /Authentication required/i
    );
  });

  it('14. parse-expense controller returns draft without auto-saving', async () => {
    let aiCalledWith = null;
    const handler = createParseExpenseHandler({
      loadGroups: async () => [FLATMATES_GROUP],
      now: () => REF_DATE,
      aiParser: async (payload) => {
        aiCalledWith = payload;
        return {
          description: 'Cab rides',
          amount: 850,
          currency: 'INR',
          expenseDate: '2026-12-29',
          category: 'travel',
          paidBy: { name: 'Current User', type: 'current_user' },
          participants: [
            { name: 'Current User', type: 'current_user' },
            { name: 'Ananya', type: 'group_member' },
          ],
          splitType: 'equal',
          customShares: null,
          groupName: 'Flatmates',
          needsClarification: false,
          clarificationQuestions: [],
          assumptions: [],
        };
      },
    });

    const req = {
      userId: CURRENT_USER.id,
      user: CURRENT_USER,
      body: {
        input: 'Add 850 for cab rides, I paid and Ananya owes me half.',
        groupId: FLATMATES_GROUP.id,
      },
    };
    const res = createMockRes();

    await handler(req, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.needsClarification, false);
    assert.equal(res.body.data.draft.amount, 85000);
    assert.equal(res.body.data.draft.id, undefined); // Never persisted to DB
    assert.ok(aiCalledWith.input.includes('cab rides'));
  });
});
