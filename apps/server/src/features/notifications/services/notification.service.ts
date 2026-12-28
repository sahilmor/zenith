import type { NotificationListSummary, NotificationSummary, NotificationType } from '@pm/types';
import type { Types } from 'mongoose';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { NotFoundError } from '../../../utils/app-error.js';
import { canSeeProject } from '../../../utils/workspace-access.js';
import { ProjectRepository } from '../../projects/repositories/project.repository.js';
import { UserModel } from '../../users/models/user.model.js';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import type { NotificationDocument } from '../models/notification.model.js';
import { NotificationRepository, type Reader } from '../repositories/notification.repository.js';
import type { ListNotificationsQuery } from '../validation/notification.validation.js';
import {
  createNotificationContent,
  type NotificationFactoryInput,
} from './notification-factory.js';
import { sendPush } from './push.service.js';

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
    private readonly projects = new ProjectRepository(),
  ) {}

  public async create(input: CreateNotificationInput): Promise<NotificationSummary | null> {
    if (input.actorId.equals(input.userId)) return null;
    const [[member], actor, project] = await Promise.all([
      this.workspaces.findActiveMembers(input.workspaceId, [input.userId]),
      UserModel.findById(input.actorId).select('name').exec(),
      input.projectId ? this.projects.findById(input.projectId) : null,
    ]);
    // Someone who left the workspace, or can't see the project, must not hear about its work.
    const mayHear =
      member && (!input.projectId || (project !== null && canSeeProject(member, project)));
    if (!mayHear && input.type !== 'workspace_invitation') return null;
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
    // Not waited for: whoever gave the card should not wait for someone else's phone.
    void sendPush(summary);
    return summary;
  }

  public async list(
    userId: Types.ObjectId,
    query: ListNotificationsQuery,
  ): Promise<NotificationListSummary> {
    const { items, total } = await this.notifications.list(await this.reader(userId), query);
    return {
      items: items.map((notification) => this.toSummary(notification)),
      page: query.page,
      limit: query.limit,
      total,
      hasMore: query.page * query.limit < total,
    };
  }

  public async unreadCount(userId: Types.ObjectId): Promise<{ count: number }> {
    return { count: await this.notifications.unreadCount(await this.reader(userId)) };
  }

  public async markRead(
    userId: Types.ObjectId,
    notificationId: Types.ObjectId,
  ): Promise<NotificationSummary> {
    const notification = await this.notifications.markRead(
      await this.reader(userId),
      notificationId,
    );
    if (!notification) throw new NotFoundError('Notification not found');
    return this.toSummary(notification);
  }

  public async markAllRead(userId: Types.ObjectId): Promise<{ updated: number }> {
    return { updated: await this.notifications.markAllRead(await this.reader(userId)) };
  }

  public async deleteOne(userId: Types.ObjectId, notificationId: Types.ObjectId): Promise<void> {
    const deleted = await this.notifications.deleteOne(await this.reader(userId), notificationId);
    if (!deleted) throw new NotFoundError('Notification not found');
  }

  /** What someone was told about a project disappears with the project, and comes back with it. */
  private async reader(userId: Types.ObjectId): Promise<Reader> {
    const memberships = await this.workspaces.listActiveMemberships(userId);
    return { userId, projectIds: await this.projects.listVisibleIds(memberships) };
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
