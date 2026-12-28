import jwt from 'jsonwebtoken';
import AppError from './AppError.js';

export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new AppError(
      'JWT_SECRET is missing or too short. Configure a strong secret in environment variables.',
      500
    );
  }
  return secret;
};

export const generateAuthToken = (userId) =>
  jwt.sign(
    {
      sub: userId.toString(),
    },
    getJwtSecret(),
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    }
  );

export const verifyAuthToken = (token) => jwt.verify(token, getJwtSecret());
