import { z } from 'zod';
import { objectIdSchema } from './ticket.js';

export const adminIdParamSchema = z.object({
  id: objectIdSchema,
});

export const createCategorySchema = z.object({
  name: z
    .string({ required_error: 'Category name is required' })
    .trim()
    .min(2, 'Category name must be at least 2 characters')
    .max(100, 'Category name must be at most 100 characters'),
  subCategories: z
    .array(z.string().trim().min(1).max(120))
    .max(50)
    .optional()
    .default([]),
});

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    subCategories: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const createClientSchema = z.object({
  name: z
    .string({ required_error: 'Client name is required' })
    .trim()
    .min(2, 'Client name must be at least 2 characters')
    .max(120, 'Client name must be at most 120 characters'),
});

export const updateClientSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const updateAgentStatusSchema = z.object({
  isActive: z.boolean(),
});
