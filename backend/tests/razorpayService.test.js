import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  assertRazorpayTestConfig,
  computeMaxPayablePaise,
  getRazorpayTestConfig,
  resolveOrderAmountPaise,
  verifyCheckoutSignature,
} from '../services/razorpayService.js';
import { recordCapturedTestSettlement } from '../controllers/razorpayController.js';

describe('Razorpay Test Checkout & Security', () => {
  it('refuses to start if RAZORPAY_KEY_ID does not begin with rzp_test_', () => {
    const liveCfg = getRazorpayTestConfig({
      keyId: 'rzp_live_123456',
      keySecret: 'secret',
    });
    assert.equal(liveCfg.enabled, false);
    assert.match(liveCfg.reason, /rzp_test_/);

    assert.throws(
      () =>
        assertRazorpayTestConfig({
          keyId: 'rzp_live_123456',
          keySecret: 'secret',
        }),
      (err) => err.statusCode === 503
    );

    const missingCfg = getRazorpayTestConfig({ keyId: '', keySecret: '' });
    assert.equal(missingCfg.enabled, false);

    const testCfg = getRazorpayTestConfig({
      keyId: 'rzp_test_abc123',
      keySecret: 'test_secret',
    });
    assert.equal(testCfg.enabled, true);
    assert.equal(testCfg.keyId, 'rzp_test_abc123');
  });

  it('verifies checkout HMAC-SHA256 signatures and rejects tampered payloads', () => {
    const secret = 'test_key_secret';
    const orderId = 'order_Test123';
    const paymentId = 'pay_Test456';
    const validSig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    assert.equal(
      verifyCheckoutSignature({ orderId, paymentId, signature: validSig, secret }),
      true
    );
    assert.equal(
      verifyCheckoutSignature({ orderId, paymentId, signature: '0'.repeat(64), secret }),
      false
    );
    assert.equal(
      verifyCheckoutSignature({ orderId, paymentId: 'pay_TAMPERED', signature: validSig, secret }),
      false
    );
  });

  it('computes max payable from real balances and rejects invalid/excessive client amounts', () => {
    const balances = [
      { userId: 'creditor', netBalance: 50000 },
      { userId: 'debtor', netBalance: -30000 },
    ];

    const maxPayable = computeMaxPayablePaise({
      balances,
      fromUserId: 'debtor',
      toUserId: 'creditor',
    });
    assert.equal(maxPayable, 30000);

    // Creditor cannot pay debtor
    assert.throws(
      () =>
        computeMaxPayablePaise({
          balances,
          fromUserId: 'creditor',
          toUserId: 'debtor',
        }),
      /do not owe/
    );

    assert.equal(resolveOrderAmountPaise({ requestedAmount: undefined, maxPayablePaise: maxPayable }), 30000);
    assert.equal(resolveOrderAmountPaise({ requestedAmount: 15000, maxPayablePaise: maxPayable }), 15000);

    assert.throws(() => resolveOrderAmountPaise({ requestedAmount: 30001, maxPayablePaise: maxPayable }), /exceeds/);
    assert.throws(() => resolveOrderAmountPaise({ requestedAmount: -100, maxPayablePaise: maxPayable }), /positive integer/);
    assert.throws(() => resolveOrderAmountPaise({ requestedAmount: 0, maxPayablePaise: maxPayable }), /positive integer/);
    assert.throws(() => resolveOrderAmountPaise({ requestedAmount: 'abc', maxPayablePaise: maxPayable }), /positive integer/);
  });

  it('prevents duplicate settlements across checkout verify and webhook replays', async () => {
    const savedSettlements = new Map();
    const order = {
      groupId: 'grp1',
      fromUser: 'u1',
      toUser: 'u2',
      amountPaise: 25000,
      razorpayOrderId: 'order_dup1',
      razorpayPaymentId: null,
      status: 'created',
      settlementId: null,
      notes: 'Test payment',
      save: async () => {},
    };

    const deps = {
      findOrder: async () => order,
      findSettlementByPaymentId: async (pid) => savedSettlements.get(pid) || null,
      createSettlementDoc: async (payload) => {
        const doc = { _id: `set_${savedSettlements.size + 1}`, ...payload };
        savedSettlements.set(payload.razorpayPaymentId, doc);
        return [doc];
      },
      touchGroup: async () => {},
      useTransaction: false,
    };

    const first = await recordCapturedTestSettlement({
      razorpayOrderId: 'order_dup1',
      razorpayPaymentId: 'pay_dup1',
      amountPaise: 25000,
      ...deps,
    });
    assert.equal(first.recorded, true);
    assert.equal(first.duplicate, false);
    assert.equal(savedSettlements.size, 1);

    // Webhook replay with exact same payment ID
    const second = await recordCapturedTestSettlement({
      razorpayOrderId: 'order_dup1',
      razorpayPaymentId: 'pay_dup1',
      amountPaise: 25000,
      ...deps,
    });
    assert.equal(second.recorded, false);
    assert.equal(second.duplicate, true);
    assert.equal(savedSettlements.size, 1);
  });
});
