import { Router } from 'express';
import { getAnalytics } from '../controllers/analyticsController.js';
import { getSpendingInsights } from '../controllers/spendingInsightsController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimiter } from '../middleware/aiRateLimit.js';

const router = Router();

router.use(protect);

router.get('/', getAnalytics);
router.get('/spending-insights', aiRateLimiter, getSpendingInsights);

export default router;
