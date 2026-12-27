import { Router } from 'express';
import {
  createAdminCategory,
  createAdminClient,
  deleteAdminCategory,
  getAdminInsights,
  listAdminAgents,
  listAdminCategories,
  listAdminClients,
  updateAdminAgent,
  updateAdminCategory,
  updateAdminClient,
} from '../controllers/adminController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { subscribeAdminStream } from '../services/realtime.js';
import {
  adminIdParamSchema,
  createCategorySchema,
  createClientSchema,
  updateAgentStatusSchema,
  updateCategorySchema,
  updateClientSchema,
} from '../validators/admin.js';

export function createAdminRouter() {
  const router = Router();

  router.use(requireAuth, requireRole('admin'));

  // Configuration: Categories & Sub-categories
  router.get('/categories', listAdminCategories);
  router.post('/categories', validate(createCategorySchema), createAdminCategory);
  router.patch(
    '/categories/:id',
    validate(adminIdParamSchema, 'params'),
    validate(updateCategorySchema),
    updateAdminCategory
  );
  router.delete('/categories/:id', validate(adminIdParamSchema, 'params'), deleteAdminCategory);

  // Configuration: Clients
  router.get('/clients', listAdminClients);
  router.post('/clients', validate(createClientSchema), createAdminClient);
  router.patch(
    '/clients/:id',
    validate(adminIdParamSchema, 'params'),
    validate(updateClientSchema),
    updateAdminClient
  );

  // Agent Availability & Status
  router.get('/stream', subscribeAdminStream);
  router.get('/agents', listAdminAgents);
  router.patch(
    '/agents/:id',
    validate(adminIdParamSchema, 'params'),
    validate(updateAgentStatusSchema),
    updateAdminAgent
  );

  // Insights & Performance
  router.get('/insights', getAdminInsights);

  return router;
}
