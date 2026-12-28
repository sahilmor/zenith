import type { NotificationSummary } from '@pm/types';
import type { Types } from 'mongoose';
import { sendNotification, WebPushError } from 'web-push';
import { env } from '../../../config/env.js';
import { captureError } from '../../../error-tracking.js';
import { logger } from '../../../utils/logger.js';
import { PushSubscriptionModel } from '../models/push-subscription.model.js';
import type { PushSubscriptionInput } from '../validation/notification.validation.js';
import { cardPath, kindOf } from './notification-factory.js';

// The ones used last. Without a limit, someone could have us call thousands for one card.
const maxDevices = 10;

/** What a browser signs up with. Null without both keys: then nothing is offered or sent. */
export const pushKey = (): string | null => (env.VAPID_PRIVATE_KEY && env.VAPID_PUBLIC_KEY) || null;

export const savePush = async (
  userId: Types.ObjectId,
  { endpoint, keys }: PushSubscriptionInput,
): Promise<void> => {
  await PushSubscriptionModel.updateOne({ endpoint }, { userId, keys }, { upsert: true });
};

export const removePush = async (userId: Types.ObjectId, endpoint: string): Promise<void> => {
  await PushSubscriptionModel.deleteOne({ userId, endpoint });
};

/** Shows it on every device they turned this on for. Never throws: it is under the bell anyway. */
export const sendPush = async (news: NotificationSummary): Promise<void> => {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = env;
  if (!publicKey || !privateKey || !kindOf[news.type]) return;
  try {
    const devices = await PushSubscriptionModel.find({ userId: news.userId })
      .sort({ updatedAt: -1 })
      .limit(maxDevices)
      .lean();
    const message = JSON.stringify({
      title: news.title,
      body: news.message,
      url: cardPath(news.projectId, news.taskId),
    });
    // Tells the push services whose messages these are. They only take a secure address.
    const subject = env.APP_URL.replace(/^http:/, 'https:');
    await Promise.all(
      devices.map(async ({ endpoint, keys }) => {
        try {
          await sendNotification({ endpoint, keys }, message, {
            vapidDetails: { subject, publicKey, privateKey },
            timeout: 10_000,
          });
        } catch (error) {
          // Turned off in the browser, or Zenith was removed from the device.
          const gone = error instanceof WebPushError && [404, 410].includes(error.statusCode);
          if (!gone) throw error;
          await PushSubscriptionModel.deleteOne({ endpoint });
        }
      }),
    );
  } catch (error) {
    captureError(error, { route: 'push' });
    logger.error('A push notification was not sent', {
      userId: news.userId,
      error: error instanceof Error ? error.message : String(error),
      ...(error instanceof WebPushError ? { status: error.statusCode, reason: error.body } : {}),
    });
  }
};
