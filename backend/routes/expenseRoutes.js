import { Router } from 'express';
import {
  createExpense,
  deleteExpense,
  getExpenses,
  getExpensesByGroupOrId,
  updateExpense,
} from '../controllers/expenseController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.post('/', createExpense);
router.get('/', getExpenses);
// Handles both GET /api/expenses/:groupId and GET /api/expenses/:id
router.get('/:id', getExpensesByGroupOrId);
router.put('/:id', updateExpense);
router.delete('/:id', deleteExpense);

export default router;
