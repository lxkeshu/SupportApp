import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { AppError } from '../middleware/errors.js';
import { issueCsrfToken } from '../middleware/csrf.js';
import {
  clearAuthCookie,
  hashPassword,
  setAuthCookie,
  signAuthToken,
  verifyPassword,
} from '../services/auth.js';
import { notifyAdminAgentsChanged } from '../services/realtime.js';

export function getCsrf(req, res) {
  const csrfToken = issueCsrfToken(req, res);
  res.json({ csrfToken });
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await hashPassword(password);
    const now = new Date();
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: 'agent',
      isActive: true,
      availabilityStatus: 'available',
      statusChangedAt: now,
      lastSeenAt: now,
    });

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    issueCsrfToken(req, res);
    notifyAdminAgentsChanged('agent_registered');

    res.status(201).json({ user: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const isMatch = await verifyPassword(password, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError('Account is deactivated.', 403, 'ACCOUNT_INACTIVE');
    }

    const now = new Date();
    user.availabilityStatus = 'available';
    user.statusChangedAt = now;
    user.lastSeenAt = now;
    await user.save();

    const token = signAuthToken(user);
    setAuthCookie(res, token);
    issueCsrfToken(req, res);
    if (user.role === 'agent') {
      notifyAdminAgentsChanged('agent_logged_in');
    }

    res.json({ user: user.toJSON() });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (token) {
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(payload.sub);
      if (user) {
        user.availabilityStatus = 'offline';
        user.statusChangedAt = new Date();
        user.lastSeenAt = null;
        await user.save();
        if (user.role === 'agent') {
          notifyAdminAgentsChanged('agent_logged_out');
        }
      }
    }
  } catch {
    // Clear cookie even if token was already expired/invalid
  }
  clearAuthCookie(res);
  res.json({ message: 'Logged out' });
}

export async function me(req, res) {
  issueCsrfToken(req, res);
  req.user.lastSeenAt = new Date();
  if (req.user.availabilityStatus === 'offline') {
    req.user.availabilityStatus = 'available';
    req.user.statusChangedAt = new Date();
  }
  await req.user.save();
  res.json({ user: req.user.toJSON() });
}

export async function heartbeat(req, res, next) {
  try {
    req.user.lastSeenAt = new Date();
    if (req.user.availabilityStatus === 'offline') {
      req.user.availabilityStatus = 'available';
      req.user.statusChangedAt = new Date();
    }
    await req.user.save();
    res.json({ ok: true, lastSeenAt: req.user.lastSeenAt });
  } catch (err) {
    next(err);
  }
}

export async function updateAvailability(req, res, next) {
  try {
    const { availabilityStatus } = req.body;
    const now = new Date();
    req.user.lastSeenAt = availabilityStatus === 'offline' ? null : now;
    if (req.user.availabilityStatus !== availabilityStatus) {
      req.user.availabilityStatus = availabilityStatus;
      req.user.statusChangedAt = now;
    }
    await req.user.save();
    if (req.user.role === 'agent') {
      notifyAdminAgentsChanged('availability_changed');
    }
    res.json({ user: req.user.toJSON() });
  } catch (err) {
    next(err);
  }
}
