import crypto from 'node:crypto';
import { Router } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errors.js';
import {
  processSendGridTrackingEvents,
  syncGmailInbox,
} from '../services/ticket.js';

function verifySecret(configured, req) {
  if (!configured) return true;
  const provided =
    (typeof req.query?.secret === 'string' && req.query.secret) ||
    req.get('x-webhook-secret') ||
    '';

  const a = Buffer.from(configured);
  const b = Buffer.from(provided);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function createWebhookRouter() {
  const router = Router();

  // SendGrid Event Webhook (delivery, bounce, open, click tracking)
  router.post('/sendgrid/events', async (req, res, next) => {
    try {
      if (!verifySecret(env.sendgrid.eventWebhookSecret, req)) {
        throw new AppError('Invalid webhook secret.', 401, 'WEBHOOK_UNAUTHORIZED');
      }
      const events = Array.isArray(req.body) ? req.body : [];
      const result = await processSendGridTrackingEvents(events);
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  });

  // External cron / PubSub trigger for Gmail inbound inbox sync
  router.post('/gmail/sync', async (req, res, next) => {
    try {
      if (!verifySecret(env.gmail.syncSecret, req)) {
        throw new AppError('Invalid sync secret.', 401, 'WEBHOOK_UNAUTHORIZED');
      }
      const summary = await syncGmailInbox();
      return res.json(summary);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
