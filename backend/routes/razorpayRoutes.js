import { Router } from 'express';
import {
  cancelTestOrder,
  createTestOrder,
  getRazorpayStatus,
  verifyTestPayment,
} from '../controllers/razorpayController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = Router();

router.use(protect);

router.get('/status', getRazorpayStatus);
router.post('/orders', createTestOrder);
router.post('/verify', verifyTestPayment);
router.post('/orders/:orderId/cancel', cancelTestOrder);

export default router;
