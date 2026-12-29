import AppError from '../utils/AppError.js';

const DEFAULT_WINDOW_MS = 60 * 1000;
const DEFAULT_MAX_REQUESTS = 20;

const buckets = new Map();

/**
 * Lightweight per-user in-memory sliding-window rate limiter for AI endpoints.
 */
export const createAiRateLimiter = ({
  windowMs = DEFAULT_WINDOW_MS,
  maxRequests = DEFAULT_MAX_REQUESTS,
} = {}) => {
  return (req, _res, next) => {
    const key = req.userId?.toString() || req.ip || 'anonymous';
    const now = Date.now();
    const cutoff = now - windowMs;

    const history = (buckets.get(key) || []).filter((timestamp) => timestamp > cutoff);

    if (history.length >= maxRequests) {
      throw new AppError(
        'Too many Smart Expense Assistant requests. Please wait a minute and try again.',
        429
      );
    }

    history.push(now);
    buckets.set(key, history);
    next();
  };
};

export const aiRateLimiter = createAiRateLimiter();
