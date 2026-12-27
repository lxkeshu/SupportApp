import { Router } from 'express';
import {
  getCsrf,
  heartbeat,
  login,
  logout,
  me,
  register,
  updateAvailability,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import {
  loginSchema,
  registerSchema,
  updateAvailabilitySchema,
} from '../validators/auth.js';

export function createAuthRouter({ rateLimiter = loginRateLimiter } = {}) {
  const router = Router();

  router.get('/csrf', getCsrf);
  router.post('/register', rateLimiter, validate(registerSchema), register);
  router.post('/login', rateLimiter, validate(loginSchema), login);
  router.post('/logout', logout);
  router.get('/me', requireAuth, me);
  router.post('/heartbeat', requireAuth, heartbeat);
  router.patch('/availability', requireAuth, validate(updateAvailabilitySchema), updateAvailability);

  return router;
}
