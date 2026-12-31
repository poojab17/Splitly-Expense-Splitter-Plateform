import { Router } from 'express';
import { deleteBudget, getBudgets, upsertBudget } from '../controllers/budgetController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/', getBudgets);
router.post('/', upsertBudget);
router.delete('/:id', deleteBudget);

export default router;
