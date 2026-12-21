import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const dateString = z.string().datetime({ offset: true });
const optionalDate = dateString.optional().nullable();
const label = z.string().trim().min(1).max(40);

export const columnTaskParamsSchema = z.object({
  params: z.object({
    columnId: objectId,
  }),
});

export const taskParamsSchema = z.object({
  params: z.object({
    taskId: objectId,
  }),
});

export const subtaskParamsSchema = z.object({
  params: z.object({
    subtaskId: objectId,
  }),
});

export const createTaskSchema = z.object({
  params: z.object({
    columnId: objectId,
  }),
  body: z.object({
    title: z.string().trim().min(2).max(180),
    description: z.string().trim().max(5000).optional().nullable(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
    status: z.enum(['open', 'in_progress', 'done']).default('open'),
    assigneeIds: z.array(objectId).max(50).default([]),
    labels: z.array(label).max(20).default([]),
    dueDate: optionalDate,
  }),
});

export const updateTaskSchema = z.object({
  params: z.object({
    taskId: objectId,
  }),
  body: z
    .object({
      columnId: objectId.optional(),
      title: z.string().trim().min(2).max(180).optional(),
      description: z.string().trim().max(5000).optional().nullable(),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
      status: z.enum(['open', 'in_progress', 'done', 'archived']).optional(),
      assigneeIds: z.array(objectId).max(50).optional(),
      labels: z.array(label).max(20).optional(),
      dueDate: optionalDate,
    })
    .refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
});

export const reorderTasksSchema = z.object({
  body: z.object({
    boardId: objectId,
    columns: z
      .array(
        z.object({
          columnId: objectId,
          taskIds: z.array(objectId),
        }),
      )
      .min(1),
  }),
});

export const createSubtaskSchema = z.object({
  params: z.object({
    taskId: objectId,
  }),
  body: z.object({
    title: z.string().trim().min(2).max(180),
    completed: z.boolean().default(false),
  }),
});

export const updateSubtaskSchema = z.object({
  params: z.object({
    subtaskId: objectId,
  }),
  body: z
    .object({
      title: z.string().trim().min(2).max(180).optional(),
      completed: z.boolean().optional(),
      order: z.coerce.number().int().min(0).optional(),
    })
    .refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
});

export const archiveTaskSchema = taskParamsSchema;
export const restoreTaskSchema = taskParamsSchema;

export type CreateTaskInput = z.infer<typeof createTaskSchema>['body'];
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>['body'];
export type ReorderTasksInput = z.infer<typeof reorderTasksSchema>['body'];
export type CreateSubtaskInput = z.infer<typeof createSubtaskSchema>['body'];
export type UpdateSubtaskInput = z.infer<typeof updateSubtaskSchema>['body'];
