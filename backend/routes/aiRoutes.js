import { Router } from 'express';
import { parseExpenseWithAI } from '../controllers/aiExpenseController.js';
import { protect } from '../middleware/authMiddleware.js';
import { aiRateLimiter } from '../middleware/aiRateLimit.js';

const router = Router();

router.use(protect);

router.post('/parse-expense', aiRateLimiter, parseExpenseWithAI);

export default router;
