import type { NotificationListSummary, NotificationSummary, NotificationType } from '@pm/types';
import type { Types } from 'mongoose';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { NotFoundError } from '../../../utils/app-error.js';
import { UserModel } from '../../users/models/user.model.js';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import type { NotificationDocument } from '../models/notification.model.js';
import { NotificationRepository } from '../repositories/notification.repository.js';
import type { ListNotificationsQuery } from '../validation/notification.validation.js';
import {
  createNotificationContent,
  type NotificationFactoryInput,
} from './notification-factory.js';

export interface CreateNotificationInput extends NotificationFactoryInput {
  readonly userId: Types.ObjectId;
  readonly workspaceId: Types.ObjectId;
  readonly projectId?: Types.ObjectId | null;
  readonly taskId?: Types.ObjectId | null;
  readonly actorId: Types.ObjectId;
  readonly metadata?: Record<string, unknown>;
}

export class NotificationService {
  public constructor(
    private readonly notifications = new NotificationRepository(),
    private readonly workspaces = new WorkspaceRepository(),
  ) {}

  public async create(input: CreateNotificationInput): Promise<NotificationSummary | null> {
    if (input.actorId.equals(input.userId)) return null;
    // Someone who left the workspace must not keep hearing about its work.
    if (input.type !== 'workspace_invitation') {
      const [member] = await this.workspaces.filterActiveMemberIds(input.workspaceId, [
        input.userId,
      ]);
      if (!member) return null;
    }

    const actor = await UserModel.findById(input.actorId).select('name').exec();
    const content = createNotificationContent({
      ...input,
      ...(actor ? { actorName: actor.name } : {}),
    });
    const notification = await this.notifications.create({
      userId: input.userId,
      workspaceId: input.workspaceId,
      projectId: input.projectId ?? null,
      taskId: input.taskId ?? null,
      actorId: input.actorId,
      type: input.type,
      title: content.title,
      message: content.message,
      metadata: input.metadata ?? {},
    });
    const summary = this.toSummary(notification);
    realtimeService.emitNotification(summary);
    return summary;
  }

  public async list(
    userId: Types.ObjectId,
    query: ListNotificationsQuery,
  ): Promise<NotificationListSummary> {
    const { items, total } = await this.notifications.list(userId, query);
    return {
      items: items.map((notification) => this.toSummary(notification)),
      page: query.page,
      limit: query.limit,
      total,
      hasMore: query.page * query.limit < total,
    };
  }

  public async unreadCount(userId: Types.ObjectId): Promise<{ count: number }> {
    return { count: await this.notifications.unreadCount(userId) };
  }

  public async markRead(
    userId: Types.ObjectId,
    notificationId: Types.ObjectId,
  ): Promise<NotificationSummary> {
    const notification = await this.notifications.markRead(notificationId, userId);
    if (!notification) throw new NotFoundError('Notification not found');
    return this.toSummary(notification);
  }

  public async markAllRead(userId: Types.ObjectId): Promise<{ updated: number }> {
    return { updated: await this.notifications.markAllRead(userId) };
  }

  public async deleteOne(userId: Types.ObjectId, notificationId: Types.ObjectId): Promise<void> {
    const deleted = await this.notifications.deleteOne(notificationId, userId);
    if (!deleted) throw new NotFoundError('Notification not found');
  }

  private toSummary(notification: NotificationDocument): NotificationSummary {
    return {
      id: notification.id,
      userId: notification.userId.toString(),
      workspaceId: notification.workspaceId?.toString() ?? null,
      projectId: notification.projectId?.toString() ?? null,
      taskId: notification.taskId?.toString() ?? null,
      actorId: notification.actorId?.toString() ?? null,
      type: notification.type as NotificationType,
      title: notification.title,
      message: notification.message,
      metadata: notification.metadata as Record<string, unknown>,
      isRead: notification.isRead,
      readAt: notification.readAt?.toISOString() ?? null,
      createdAt: notification.createdAt.toISOString(),
      updatedAt: notification.updatedAt.toISOString(),
    };
  }
}

export const notificationService = new NotificationService();
