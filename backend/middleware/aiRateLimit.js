import AppError from '../utils/AppError.js';

const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_MAX_REQUESTS = 20;
const PRUNE_THRESHOLD = 1000;

/**
 * Lightweight per-key in-memory sliding-window rate limiter with stale-bucket pruning.
 */
export const createRateLimiter = ({
  windowMs = DEFAULT_WINDOW_MS,
  maxRequests = DEFAULT_MAX_REQUESTS,
  message = 'Too many requests. Please wait a moment and try again.',
  keyFn = (req) => req.userId?.toString() || req.ip || 'anonymous',
} = {}) => {
  const buckets = new Map();

  const prune = (cutoff) => {
    for (const [bucketKey, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(bucketKey);
      } else {
        buckets.set(bucketKey, fresh);
      }
    }
  };

  return (req, res, next) => {
    const key = keyFn(req);
    const now = Date.now();
    const cutoff = now - windowMs;

    if (buckets.size > PRUNE_THRESHOLD) {
      prune(cutoff);
    }

    const history = (buckets.get(key) || []).filter((timestamp) => timestamp > cutoff);

    if (history.length >= maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((history[0] + windowMs - now) / 1000)
      );
      res.set('Retry-After', String(retryAfterSeconds));
      throw new AppError(message, 429);
    }

    history.push(now);
    buckets.set(key, history);
    next();
  };
};

export const createAiRateLimiter = (options = {}) =>
  createRateLimiter({
    windowMs: DEFAULT_WINDOW_MS,
    maxRequests: DEFAULT_MAX_REQUESTS,
    message:
      'Too many Smart Expense Assistant requests. Please wait a minute and try again.',
    ...options,
  });

export const aiRateLimiter = createAiRateLimiter();

export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  keyFn: (req) => `${req.ip || 'unknown'}:${req.path || ''}`,
});
