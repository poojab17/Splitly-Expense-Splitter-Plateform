import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { verifyAuthToken } from '../utils/token.js';

export const protect = async (req, _res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Provide a Bearer token.', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token is missing.', 401);
  }

  const decoded = verifyAuthToken(token);
  const userId = decoded?.sub;

  if (!userId) {
    throw new AppError('Invalid authentication token payload.', 401);
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User associated with this token no longer exists.', 401);
  }

  req.user = user.toSafeObject();
  req.userId = user._id.toString();
  next();
};
