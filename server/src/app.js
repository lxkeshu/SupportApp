import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { verifyCsrf } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { ticketRateLimiter } from './middleware/rateLimit.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createLookupRouter } from './routes/lookupRoutes.js';
import { createNotificationRouter } from './routes/notificationRoutes.js';
import { createTicketRouter } from './routes/ticketRoutes.js';
import { createWebhookRouter } from './routes/webhookRoutes.js';

export function createApp({ authRateLimiter, ticketRateLimiter: customTicketRateLimiter } = {}) {
  const app = express();

  // Required behind reverse proxies (Render, Fly, Railway) for rate-limiting & secure cookies
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    })
  );
  // Allow base64 image attachments up to ~12mb JSON payload cleanly
  app.use(express.json({ limit: '12mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, status: 'up' });
  });

  // External webhooks (e.g. SendGrid Inbound Parse) do not carry browser CSRF cookies
  app.use('/api/webhooks', createWebhookRouter());

  app.use('/api', verifyCsrf);
  app.use('/api/auth', createAuthRouter({ rateLimiter: authRateLimiter }));
  app.use('/api/admin', createAdminRouter());
  app.use('/api/notifications', createNotificationRouter());
  app.use('/api', createLookupRouter());
  app.use('/api/tickets', createTicketRouter({ rateLimiter: customTicketRateLimiter || ticketRateLimiter }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
