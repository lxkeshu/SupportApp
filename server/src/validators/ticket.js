import { z } from 'zod';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '../models/Ticket.js';

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const objectIdSchema = z
  .string()
  .regex(OBJECT_ID_REGEX, 'Invalid identifier format');

const emptyToUndefined = (schema) =>
  z.preprocess((val) => (val === '' ? undefined : val), schema);

const optionalUrlSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim() : val ?? ''),
  z.union([
    z.literal(''),
    z
      .string()
      .url('Please enter a valid URL starting with http:// or https://')
      .refine((u) => /^https?:\/\//i.test(u), 'URL must start with http:// or https://'),
  ])
);

export const customerDetailsSchema = z
  .object({
    name: z
      .string({ required_error: 'Customer name is required' })
      .trim()
      .min(2, 'Customer name must be at least 2 characters')
      .max(120, 'Customer name must be at most 120 characters'),
    number: z
      .string({ required_error: 'Customer phone number is required' })
      .trim()
      .min(5, 'Phone number must be at least 5 characters')
      .max(30, 'Phone number must be at most 30 characters'),
    email: z
      .string({ required_error: 'Customer email is required' })
      .trim()
      .toLowerCase()
      .email('Please enter a valid customer email address'),
    isAnonymousClient: z.boolean().default(false),
    clientId: emptyToUndefined(objectIdSchema.nullable().optional()).default(null),
  })
  .refine((data) => data.isAnonymousClient || Boolean(data.clientId), {
    message: 'Select a company client or choose Anonymous.',
    path: ['clientId'],
  });

export const ticketImageSchema = z.object({
  name: z.string().trim().min(1).max(200),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']),
  size: z.number().int().positive().max(2 * 1024 * 1024, 'Each image must be under 2 MB'),
  dataUrl: z
    .string()
    .regex(
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/,
      'Invalid image format'
    ),
});

export const reviewsSchema = z.object({
  g2: optionalUrlSchema.default(''),
  capterra: optionalUrlSchema.default(''),
  google: optionalUrlSchema.default(''),
  social: optionalUrlSchema.default(''),
});

export const ticketIdParamSchema = z.object({
  id: objectIdSchema,
});

export const createTicketSchema = z.object({
  subject: z
    .string({ required_error: 'Subject is required' })
    .trim()
    .min(3, 'Subject must be at least 3 characters')
    .max(200, 'Subject must be at most 200 characters'),
  description: z
    .string({ required_error: 'Description is required' })
    .trim()
    .min(5, 'Description must be at least 5 characters')
    .max(10000, 'Description must be at most 10000 characters'),
  priority: z.enum(TICKET_PRIORITIES).default('medium'),
  customerDetails: customerDetailsSchema,
  categoryId: emptyToUndefined(objectIdSchema.nullable().optional()).default(null),
  subCategory: z.string().trim().max(120).optional().default(''),
  rca: z.string().trim().max(5000).optional().default(''),
  images: z.array(ticketImageSchema).max(5, 'Maximum 5 images allowed').optional().default([]),
  reviews: reviewsSchema.optional().default({ g2: '', capterra: '', google: '', social: '' }),
});

export const updateTicketSchema = z
  .object({
    status: z.enum(TICKET_STATUSES).optional(),
    priority: z.enum(TICKET_PRIORITIES).optional(),
    categoryId: emptyToUndefined(objectIdSchema.nullable().optional()),
    subCategory: z.string().trim().max(120).optional(),
    rca: z.string().trim().max(5000).optional(),
    assigneeId: z.unknown().optional(),
    images: z.array(ticketImageSchema).max(5, 'Maximum 5 images allowed').optional(),
    reviews: reviewsSchema.partial().optional(),
  })
  .refine((data) => data.assigneeId === undefined, {
    message: 'Direct assignment is disabled. Send an assignment request with a note.',
    path: ['assigneeId'],
  })
  .refine((data) => Object.keys(data).some((key) => key !== 'assigneeId'), {
    message: 'At least one field must be provided to update.',
  });

export const createAssignmentRequestSchema = z.object({
  toAgentId: objectIdSchema,
  note: z
    .string({ required_error: 'A handoff note is required when requesting assignment' })
    .trim()
    .min(2, 'Please add a note explaining the assignment request')
    .max(2000, 'Note must be at most 2000 characters'),
});

export const respondAssignmentRequestSchema = z
  .object({
    decision: z.enum(['accept', 'reject'], {
      required_error: 'Decision must be accept or reject',
    }),
    note: z.string().trim().max(2000).optional().default(''),
  })
  .refine((data) => data.decision !== 'reject' || data.note.trim().length >= 2, {
    message: 'Please provide a note explaining why you are rejecting this assignment.',
    path: ['note'],
  });

export const createMessageSchema = z.object({
  body: z
    .string({ required_error: 'Note cannot be empty' })
    .trim()
    .min(1, 'Note cannot be empty')
    .max(10000, 'Note must be at most 10000 characters'),
  attachments: z.array(ticketImageSchema).max(5, 'Maximum 5 images allowed').optional().default([]),
});

export const sendCustomerEmailSchema = z.object({
  to: z
    .string({ required_error: 'Recipient email is required' })
    .trim()
    .toLowerCase()
    .email('Please enter a valid recipient email address'),
  subject: z
    .string({ required_error: 'Email subject is required' })
    .trim()
    .min(2, 'Email subject must be at least 2 characters')
    .max(200, 'Email subject must be at most 200 characters'),
  body: z
    .string({ required_error: 'Email body is required' })
    .trim()
    .min(5, 'Email body must be at least 5 characters')
    .max(10000, 'Email body must be at most 10000 characters'),
  templateId: z.string().trim().max(50).optional().default('custom'),
  markResolved: z.boolean().optional().default(false),
});

export const DATE_RANGE_OPTIONS = ['today', 'yesterday', '7d', 'custom'];

export const listTicketsQuerySchema = z.object({
  status: emptyToUndefined(z.enum(TICKET_STATUSES).optional()),
  priority: emptyToUndefined(z.enum(TICKET_PRIORITIES).optional()),
  assignee: emptyToUndefined(
    z.union([z.enum(['all', 'me', 'unassigned']), objectIdSchema]).optional()
  ),
  client: emptyToUndefined(z.union([z.enum(['anonymous']), objectIdSchema]).optional()),
  dateRange: emptyToUndefined(z.enum(DATE_RANGE_OPTIONS).optional()),
  startDate: emptyToUndefined(z.string().trim().max(32).optional()),
  endDate: emptyToUndefined(z.string().trim().max(32).optional()),
  q: emptyToUndefined(z.string().trim().max(100).optional()),
  page: emptyToUndefined(z.coerce.number().int().min(1).default(1)),
  limit: emptyToUndefined(z.coerce.number().int().min(1).max(100).default(20)),
});
