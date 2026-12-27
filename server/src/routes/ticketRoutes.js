import { Router } from 'express';
import {
  cancelAssignmentRequestHandler,
  claimTicketHandler,
  createAssignmentRequestHandler,
  createTicket,
  createTicketMessage,
  getGmailInboxStatusHandler,
  getTicket,
  listTicketEvents,
  listTicketMessages,
  listTickets,
  respondAssignmentRequestHandler,
  sendCustomerEmailHandler,
  syncGmailInboxHandler,
  updateTicket,
} from '../controllers/ticketController.js';
import { requireAuth } from '../middleware/auth.js';
import { ticketRateLimiter } from '../middleware/rateLimit.js';
import { requireRole } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import {
  createAssignmentRequestSchema,
  createMessageSchema,
  createTicketSchema,
  listTicketsQuerySchema,
  respondAssignmentRequestSchema,
  sendCustomerEmailSchema,
  ticketIdParamSchema,
  updateTicketSchema,
} from '../validators/ticket.js';

export function createTicketRouter({ rateLimiter = ticketRateLimiter } = {}) {
  const router = Router();

  router.use(requireAuth, requireRole('agent', 'admin'));

  router.get('/', validate(listTicketsQuerySchema, 'query'), listTickets);
  router.post('/', rateLimiter, validate(createTicketSchema), createTicket);
  router.get('/inbox-status', getGmailInboxStatusHandler);
  router.post('/sync-gmail', syncGmailInboxHandler);

  router.get('/:id', validate(ticketIdParamSchema, 'params'), getTicket);
  router.patch(
    '/:id',
    validate(ticketIdParamSchema, 'params'),
    validate(updateTicketSchema),
    updateTicket
  );

  router.post(
    '/:id/claim',
    validate(ticketIdParamSchema, 'params'),
    claimTicketHandler
  );
  router.post(
    '/:id/send-email',
    rateLimiter,
    validate(ticketIdParamSchema, 'params'),
    validate(sendCustomerEmailSchema),
    sendCustomerEmailHandler
  );

  router.post(
    '/:id/assign-request',
    validate(ticketIdParamSchema, 'params'),
    validate(createAssignmentRequestSchema),
    createAssignmentRequestHandler
  );
  router.post(
    '/:id/assign-request/respond',
    validate(ticketIdParamSchema, 'params'),
    validate(respondAssignmentRequestSchema),
    respondAssignmentRequestHandler
  );
  router.delete(
    '/:id/assign-request',
    validate(ticketIdParamSchema, 'params'),
    cancelAssignmentRequestHandler
  );

  router.get('/:id/messages', validate(ticketIdParamSchema, 'params'), listTicketMessages);
  router.post(
    '/:id/messages',
    rateLimiter,
    validate(ticketIdParamSchema, 'params'),
    validate(createMessageSchema),
    createTicketMessage
  );

  router.get('/:id/events', validate(ticketIdParamSchema, 'params'), listTicketEvents);

  return router;
}
