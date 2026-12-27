import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from './errors.js';

export const AUTH_COOKIE_NAME = 'token';

export async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHENTICATED'));
    }

    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.sub);

    if (!user) {
      return next(new AppError('Authentication required.', 401, 'UNAUTHENTICATED'));
    }

    if (!user.isActive) {
      return next(new AppError('Account is deactivated.', 403, 'ACCOUNT_INACTIVE'));
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}
