import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { Category } from '../models/Category.js';
import { Client } from '../models/Client.js';
import { User } from '../models/User.js';

export function createLookupRouter() {
  const router = Router();

  router.use(requireAuth, requireRole('agent', 'admin'));

  router.get('/clients', async (_req, res, next) => {
    try {
      const clients = await Client.find({ isActive: true }).sort({ name: 1 });
      res.json({ clients: clients.map((c) => c.toJSON()) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/categories', async (_req, res, next) => {
    try {
      const categories = await Category.find().sort({ name: 1 });
      res.json({ categories: categories.map((c) => c.toJSON()) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/agents', async (_req, res, next) => {
    try {
      const agents = await User.find({ isActive: true })
        .select('name email role availabilityStatus statusChangedAt')
        .sort({ name: 1 });
      res.json({ agents: agents.map((a) => a.toJSON()) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
