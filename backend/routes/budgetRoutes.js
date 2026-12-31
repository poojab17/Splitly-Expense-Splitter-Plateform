import { Router } from 'express';
import {
  deleteBudget,
  getBudgetSummary,
  getBudgets,
  upsertBudget,
} from '../controllers/budgetController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/', getBudgets);
router.get('/summary', getBudgetSummary);
router.post('/', upsertBudget);
router.delete('/:id', deleteBudget);

export default router;
