import { Router } from 'express';
import { verifyToken } from '../../../middleware/auth.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  readPushKey,
  removePushDevice,
  savePushDevice,
  unreadCount,
} from '../controllers/notification.controller.js';
import {
  listNotificationsSchema,
  notificationParamsSchema,
  removePushSchema,
  savePushSchema,
} from '../validation/notification.validation.js';

export const notificationRouter = Router();

notificationRouter.use(verifyToken);

notificationRouter.get('/', validate(listNotificationsSchema), listNotifications);
notificationRouter.get('/unread-count', unreadCount);
notificationRouter.get('/push', readPushKey);
notificationRouter.put('/push', validate(savePushSchema), savePushDevice);
notificationRouter.delete('/push', validate(removePushSchema), removePushDevice);
notificationRouter.patch(
  '/:notificationId/read',
  validate(notificationParamsSchema),
  markNotificationRead,
);
notificationRouter.patch('/read-all', markAllNotificationsRead);
notificationRouter.delete(
  '/:notificationId',
  validate(notificationParamsSchema),
  deleteNotification,
);
