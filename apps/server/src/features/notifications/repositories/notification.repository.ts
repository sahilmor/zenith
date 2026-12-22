import type { NotificationType } from '@pm/types';
import type { Types } from 'mongoose';
import { NotificationModel, type NotificationDocument } from '../models/notification.model.js';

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
    userId: Types.ObjectId,
    { page, limit }: { page: number; limit: number },
  ): Promise<{ items: NotificationDocument[]; total: number }> {
    const [items, total] = await Promise.all([
      NotificationModel.find({ userId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec() as Promise<NotificationDocument[]>,
      NotificationModel.countDocuments({ userId }).exec(),
    ]);
    return { items, total };
  }

  public async unreadCount(userId: Types.ObjectId): Promise<number> {
    return NotificationModel.countDocuments({ userId, isRead: false }).exec();
  }

  public async markRead(
    notificationId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<NotificationDocument | null> {
    return NotificationModel.findOneAndUpdate(
      { _id: notificationId, userId },
      { isRead: true, readAt: new Date() },
      { new: true },
    ).exec() as Promise<NotificationDocument | null>;
  }

  public async markAllRead(userId: Types.ObjectId): Promise<number> {
    const result = await NotificationModel.updateMany(
      { userId, isRead: false },
      { isRead: true, readAt: new Date() },
    ).exec();
    return result.modifiedCount;
  }

  public async deleteOne(notificationId: Types.ObjectId, userId: Types.ObjectId): Promise<boolean> {
    const result = await NotificationModel.deleteOne({ _id: notificationId, userId }).exec();
    return result.deletedCount === 1;
  }
}
