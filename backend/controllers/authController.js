import crypto from 'node:crypto';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { generateAuthToken } from '../utils/token.js';
import { sendResponse } from '../utils/response.js';
import {
  validateForgotPasswordInput,
  validateLoginInput,
  validateRegisterInput,
  validateResetPasswordInput,
  validateUpdateProfileInput,
} from '../validators/authValidators.js';

export const register = async (req, res) => {
  const { isValid, errors, sanitized } = validateRegisterInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const existingUser = await User.findOne({ email: sanitized.email });
  if (existingUser) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const user = await User.create({
    name: sanitized.name,
    email: sanitized.email,
    password: sanitized.password,
    avatar: sanitized.avatar,
  });

  const token = generateAuthToken(user._id);

  return sendResponse(res, 201, {
    success: true,
    message: 'User registered successfully.',
    data: {
      user: user.toSafeObject(),
      token,
    },
  });
};

export const login = async (req, res) => {
  const { isValid, errors, sanitized } = validateLoginInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const user = await User.findOne({ email: sanitized.email }).select('+password');
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (!user.password) {
    const providerLabel = user.authProvider === 'apple' ? 'Apple' : 'Google';
    throw new AppError(
      `This account uses ${providerLabel} sign-in. Please continue with ${providerLabel}.`,
      401
    );
  }

  const isPasswordValid = await user.comparePassword(sanitized.password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = generateAuthToken(user._id);

  return sendResponse(res, 200, {
    success: true,
    message: 'Login successful.',
    data: {
      user: user.toSafeObject(),
      token,
    },
  });
};

export const getMe = async (req, res) =>
  sendResponse(res, 200, {
    success: true,
    message: 'Current user fetched successfully.',
    data: {
      user: req.user,
    },
  });

export const updateMe = async (req, res) => {
  const { isValid, errors, sanitized } = validateUpdateProfileInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const user = await User.findById(req.userId);
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  if (sanitized.name !== undefined) user.name = sanitized.name;
  if (sanitized.upiId !== undefined) user.upiId = sanitized.upiId;
  await user.save();

  return sendResponse(res, 200, {
    success: true,
    message: 'Profile updated successfully.',
    data: {
      user: user.toSafeObject(),
    },
  });
};

export const forgotPassword = async (req, res) => {
  const { isValid, errors } = validateForgotPasswordInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  // Email delivery is not configured yet. Never fake reset email delivery or expose tokens.
  return sendResponse(res, 501, {
    success: false,
    message:
      'Password reset email delivery is not configured yet. Please configure an email provider before enabling password resets.',
    data: null,
  });
};

export const resetPassword = async (req, res) => {
  const { isValid, errors, sanitized } = validateResetPasswordInput(req.body);
  if (!isValid) {
    throw new AppError(errors.join(' '), 400);
  }

  const tokenHash = crypto.createHash('sha256').update(sanitized.token).digest('hex');

  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+password +resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!user) {
    throw new AppError('Reset token is invalid or has expired.', 400);
  }

  user.password = sanitized.password;
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpiresAt = null;
  await user.save();

  return sendResponse(res, 200, {
    success: true,
    message: 'Password has been reset successfully. Please log in with your new password.',
    data: null,
  });
};
