import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const color = z
  .string()
  .trim()
  .regex(/^#[0-9a-f]{6}$/i, 'Use a hex color');

export const boardParamsSchema = z.object({
  params: z.object({
    boardId: objectId,
  }),
});

export const columnParamsSchema = z.object({
  params: z.object({
    columnId: objectId,
  }),
});

export const createColumnSchema = z.object({
  params: z.object({
    boardId: objectId,
  }),
  body: z.object({
    name: z.string().trim().min(2).max(80),
    color: color.optional().nullable(),
    limit: z.coerce.number().int().positive().optional().nullable(),
    done: z.boolean().optional(),
  }),
});

export const updateColumnSchema = z.object({
  params: z.object({
    columnId: objectId,
  }),
  body: z
    .object({
      name: z.string().trim().min(2).max(80).optional(),
      color: color.optional().nullable(),
      limit: z.coerce.number().int().positive().optional().nullable(),
      done: z.boolean().optional(),
      archived: z.boolean().optional(),
    })
    .refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
});

export type CreateColumnInput = z.infer<typeof createColumnSchema>['body'];
export type UpdateColumnInput = z.infer<typeof updateColumnSchema>['body'];
