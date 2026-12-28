import { Router } from 'express';
import {
  createSettlement,
  getGroupBalances,
  getGroupSettlements,
} from '../controllers/settlementController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.post('/', createSettlement);
router.get('/:groupId/balances', getGroupBalances);
router.get('/:groupId', getGroupSettlements);

export default router;
