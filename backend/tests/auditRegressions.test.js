import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidObjectId } from '../validators/groupValidators.js';
import { createRateLimiter } from '../middleware/aiRateLimit.js';

describe('Audit regression tests', () => {
  it('isValidObjectId rejects 12-char non-hex strings and accepts 24-hex ObjectIds', () => {
    assert.equal(isValidObjectId('123456789012'), false);
    assert.equal(isValidObjectId('not-an-id'), false);
    assert.equal(isValidObjectId(''), false);
    assert.equal(isValidObjectId(null), false);
    assert.equal(isValidObjectId(undefined), false);
    assert.equal(isValidObjectId('507f1f77bcf86cd799439011'), true);
    assert.equal(isValidObjectId('507F1F77BCF86CD799439011'), true);
  });

  it('createRateLimiter blocks requests over limit and sets Retry-After header', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      message: 'Rate limited',
    });

    const headers = {};
    const res = {
      set: (key, val) => {
        headers[key] = val;
      },
    };
    const req = { userId: 'user-1', ip: '127.0.0.1', path: '/login' };

    let nextCalls = 0;
    const next = () => {
      nextCalls += 1;
    };

    limiter(req, res, next);
    limiter(req, res, next);
    assert.equal(nextCalls, 2);

    assert.throws(
      () => limiter(req, res, next),
      (err) => err.statusCode === 429 && err.message === 'Rate limited'
    );
    assert.ok(Number(headers['Retry-After']) >= 1);
  });
});
