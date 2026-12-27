import rateLimit from 'express-rate-limit';

export function createLoginRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 15,
} = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    },
  });
}

export function createTicketRateLimiter({
  windowMs = 60 * 1000,
  max = 30,
} = {}) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please try again later.',
      },
    },
  });
}

export const loginRateLimiter = createLoginRateLimiter();
export const ticketRateLimiter = createTicketRateLimiter();
