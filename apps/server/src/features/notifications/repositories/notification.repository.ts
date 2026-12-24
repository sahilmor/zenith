import type { NotificationType } from '@pm/types';
import type { Types } from 'mongoose';
import { NotificationModel, type NotificationDocument } from '../models/notification.model.js';

export interface Reader {
  readonly userId: Types.ObjectId;
  readonly projectIds: Types.ObjectId[];
}

/** Null is for what isn't about a project, such as an invitation. */
const readableBy = ({ userId, projectIds }: Reader) => ({
  userId,
  projectId: { $in: [null, ...projectIds] },
});

export class NotificationRepository {
  public async create(input: {
    userId: Types.ObjectId;
    workspaceId?: Types.ObjectId | null;
    projectId?: Types.ObjectId | null;
    taskId?: Types.ObjectId | null;
    actorId?: Types.ObjectId | null;
    type: NotificationType;
    title: string;
    message: string;
    metadata?: Record<string, unknown>;
  }): Promise<NotificationDocument> {
    return NotificationModel.create(input) as Promise<NotificationDocument>;
  }

  public async list(
    reader: Reader,
    { page, limit }: { page: number; limit: number },
  ): Promise<{ items: NotificationDocument[]; total: number }> {
    const [items, total] = await Promise.all([
      NotificationModel.find(readableBy(reader))
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec() as Promise<NotificationDocument[]>,
      NotificationModel.countDocuments(readableBy(reader)).exec(),
    ]);
    return { items, total };
  }

  public async unreadCount(reader: Reader): Promise<number> {
    return NotificationModel.countDocuments({ ...readableBy(reader), isRead: false }).exec();
  }

  public async markRead(
    reader: Reader,
    notificationId: Types.ObjectId,
  ): Promise<NotificationDocument | null> {
    return NotificationModel.findOneAndUpdate(
      { ...readableBy(reader), _id: notificationId },
      { isRead: true, readAt: new Date() },
      { new: true },
    ).exec() as Promise<NotificationDocument | null>;
  }

  public async markAllRead(reader: Reader): Promise<number> {
    const result = await NotificationModel.updateMany(
      { ...readableBy(reader), isRead: false },
      { isRead: true, readAt: new Date() },
    ).exec();
    return result.modifiedCount;
  }

  public async deleteOne(reader: Reader, notificationId: Types.ObjectId): Promise<boolean> {
    const result = await NotificationModel.deleteOne({
      ...readableBy(reader),
      _id: notificationId,
    }).exec();
    return result.deletedCount === 1;
  }
}
