import { Router } from 'express';
import { AppError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { Notification } from '../models/Notification.js';
import { ticketIdParamSchema } from '../validators/ticket.js';

export function createNotificationRouter() {
  const router = Router();

  router.use(requireAuth, requireRole('agent', 'admin'));

  router.get('/', async (req, res, next) => {
    try {
      const [notifications, unreadCount] = await Promise.all([
        Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30),
        Notification.countDocuments({ userId: req.user._id, read: false }),
      ]);

      res.json({
        notifications: notifications.map((n) => n.toJSON()),
        unreadCount,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id/read', validate(ticketIdParamSchema, 'params'), async (req, res, next) => {
    try {
      const notification = await Notification.findOne({
        _id: req.params.id,
        userId: req.user._id,
      });

      if (!notification) {
        throw new AppError('Notification not found.', 404, 'NOT_FOUND');
      }

      if (!notification.read) {
        notification.read = true;
        await notification.save();
      }

      res.json({ notification: notification.toJSON() });
    } catch (err) {
      next(err);
    }
  });

  router.post('/read-all', async (req, res, next) => {
    try {
      await Notification.updateMany(
        { userId: req.user._id, read: false },
        { $set: { read: true } }
      );
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
