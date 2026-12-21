import { z } from 'zod';

export const listNotificationsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

export const notificationParamsSchema = z.object({
  params: z.object({
    notificationId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id'),
  }),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsSchema>['query'];
