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

// We send to this address, so it has to be one of the browser makers' push services and nothing else.
const pushServices =
  /(^|\.)(google(apis)?\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/;
const endpoint = z.url({ protocol: /^https$/, hostname: pushServices }).max(1000);

export const savePushSchema = z.object({
  body: z.object({
    endpoint,
    keys: z.object({
      p256dh: z.string().regex(/^[\w-]{87}=?$/),
      auth: z.string().regex(/^[\w-]{22}(==)?$/),
    }),
  }),
});

export const removePushSchema = z.object({ body: z.object({ endpoint }) });

export type PushSubscriptionInput = z.infer<typeof savePushSchema>['body'];
export type ListNotificationsQuery = z.infer<typeof listNotificationsSchema>['query'];
