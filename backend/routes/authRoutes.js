import { Router } from 'express';
import {
  forgotPassword,
  getMe,
  login,
  register,
  resetPassword,
} from '../controllers/authController.js';
import {
  handleOAuthCallback,
  initiateOAuth,
  listOAuthProviders,
} from '../controllers/oauthController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authRateLimiter } from '../middleware/aiRateLimit.js';

const router = Router();

router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, login);
router.get('/me', protect, getMe);
router.post('/forgot-password', authRateLimiter, forgotPassword);
router.post('/reset-password', authRateLimiter, resetPassword);

router.get('/oauth/providers', listOAuthProviders);
router.get('/oauth/:provider', initiateOAuth);
router.get('/oauth/:provider/callback', handleOAuthCallback);
router.post('/oauth/:provider/callback', handleOAuthCallback);

export default router;
