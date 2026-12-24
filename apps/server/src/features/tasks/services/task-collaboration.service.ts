import type { TaskActivitySummary, TaskCommentSummary, WorkspaceRole } from '@pm/types';
import { Types } from 'mongoose';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { ForbiddenError, NotFoundError } from '../../../utils/app-error.js';
import { canSeeProject, requireProjectAccess } from '../../../utils/workspace-access.js';
import { ProjectRepository } from '../../projects/repositories/project.repository.js';
import { notificationService } from '../../notifications/services/notification.service.js';
import type { UserDocument } from '../../users/models/user.model.js';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import type { CommentDocument } from '../models/comment.model.js';
import type { TaskActivityDocument } from '../models/task-activity.model.js';
import type { TaskDocument } from '../models/task.model.js';
import {
  CommentRepository,
  TaskActivityRepository,
} from '../repositories/task-collaboration.repository.js';
import { TaskRepository } from '../repositories/task.repository.js';
import { findMentionedUserIds } from '../utils/mentions.js';
import type { CommentInput } from '../validation/task-collaboration.validation.js';

const taskWriteRoles = new Set<WorkspaceRole>(['owner', 'admin', 'manager', 'member']);

export class TaskCollaborationService {
  public constructor(
    private readonly tasks = new TaskRepository(),
    private readonly comments = new CommentRepository(),
    private readonly activities = new TaskActivityRepository(),
    private readonly workspaces = new WorkspaceRepository(),
    private readonly projects = new ProjectRepository(),
  ) {}

  public async createComment(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CommentInput,
  ): Promise<TaskCommentSummary> {
    const task = await this.requireTaskWriteAccess(taskId, userId);
    const comment = await this.comments.create({
      taskId,
      authorId: userId,
      content: input.content,
      mentionedUserIds: await this.findMentions(task, input.content),
    });
    await Promise.all([
      this.recordTaskActivity(task, userId, 'comment.added', { commentId: comment.id }),
      this.notifyMentions(task, userId, comment.mentionedUserIds),
    ]);
    const summary = this.toCommentSummary(comment);
    this.emitCommentChange(task, userId, 'created', summary);
    return summary;
  }

  public async listComments(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskCommentSummary[]> {
    const [comments] = await Promise.all([
      this.comments.listByTask(taskId),
      this.requireTaskAccess(taskId, userId),
    ]);
    return comments.map((comment) => this.toCommentSummary(comment));
  }

  public async updateComment(
    commentId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CommentInput,
  ): Promise<TaskCommentSummary> {
    const { comment, task } = await this.requireOwnComment(commentId, userId);
    const mentions = await this.findMentions(task, input.content);
    const updated = await this.comments.update(commentId, input.content, mentions);
    if (!updated) throw new NotFoundError('Comment not found');
    const alreadyNotified = new Set(comment.mentionedUserIds.map((id) => id.toString()));
    await Promise.all([
      this.recordTaskActivity(task, userId, 'comment.updated', { commentId: comment.id }),
      this.notifyMentions(
        task,
        userId,
        mentions.filter((id) => !alreadyNotified.has(id.toString())),
      ),
    ]);
    const summary = this.toCommentSummary(updated);
    this.emitCommentChange(task, userId, 'updated', summary);
    return summary;
  }

  public async deleteComment(commentId: Types.ObjectId, userId: Types.ObjectId): Promise<void> {
    const { comment, task } = await this.requireOwnComment(commentId, userId);
    await this.comments.deleteThread(commentId);
    await this.recordTaskActivity(task, userId, 'comment.deleted', { commentId: comment.id });
    this.emitCommentChange(task, userId, 'deleted', { commentId: comment.id });
  }

  public async createReply(
    commentId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CommentInput,
  ): Promise<TaskCommentSummary> {
    const parent = await this.comments.findById(commentId);
    if (!parent) throw new NotFoundError('Comment not found');
    const task = await this.requireTaskWriteAccess(parent.taskId, userId);
    const reply = await this.comments.create({
      taskId: parent.taskId,
      parentCommentId: commentId,
      authorId: userId,
      content: input.content,
      mentionedUserIds: await this.findMentions(task, input.content),
    });
    await Promise.all([
      this.recordTaskActivity(task, userId, 'comment.replied', { commentId: reply.id }),
      notificationService.create({
        userId: parent.authorId,
        workspaceId: task.workspaceId,
        projectId: task.projectId,
        taskId: task._id,
        actorId: userId,
        type: 'comment_reply',
        taskTitle: task.title,
      }),
      // The author of the comment already hears about the reply itself.
      this.notifyMentions(
        task,
        userId,
        reply.mentionedUserIds.filter((id) => !id.equals(parent.authorId)),
      ),
    ]);
    const summary = this.toCommentSummary(reply);
    this.emitCommentChange(task, userId, 'created', summary);
    return summary;
  }

  public async listActivity(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskActivitySummary[]> {
    const [activity] = await Promise.all([
      this.activities.listByTask(taskId),
      this.requireTaskAccess(taskId, userId),
    ]);
    return activity.map((item) => this.toActivitySummary(item));
  }

  private async findMentions(task: TaskDocument, content: string): Promise<Types.ObjectId[]> {
    if (!content.includes('@')) return [];
    const [members, project] = await Promise.all([
      this.workspaces.listMembers(task.workspaceId),
      this.projects.findById(task.projectId),
    ]);
    if (!project) return [];
    const people = members
      .filter((member) => member.status === 'active' && member.userId)
      .filter((member) => canSeeProject(member, project))
      .map((member) => member.userId as unknown as UserDocument)
      .map((user) => ({ id: user.id as string, name: user.name }));
    return findMentionedUserIds(content, people).map((id) => new Types.ObjectId(id));
  }

  private async notifyMentions(
    task: TaskDocument,
    actorId: Types.ObjectId,
    recipients: Types.ObjectId[],
  ): Promise<void> {
    await Promise.all(
      recipients.map((userId) =>
        notificationService.create({
          userId,
          workspaceId: task.workspaceId,
          projectId: task.projectId,
          taskId: task._id,
          actorId,
          type: 'comment_mention',
          taskTitle: task.title,
        }),
      ),
    );
  }

  private emitCommentChange(
    task: TaskDocument,
    userId: Types.ObjectId,
    action: 'created' | 'updated' | 'deleted',
    data: unknown,
  ): void {
    realtimeService.emitMutation({
      resource: 'comment',
      action,
      workspaceId: task.workspaceId.toString(),
      projectId: task.projectId.toString(),
      boardId: task.boardId.toString(),
      taskId: task.id,
      actorId: userId.toString(),
      data,
    });
  }

  private async requireTaskAccess(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
    roles?: ReadonlySet<WorkspaceRole>,
  ): Promise<TaskDocument> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundError('Task not found');
    const project = this.projects.findById(task.projectId);
    await requireProjectAccess(this.workspaces, task.workspaceId, userId, project, {
      ...(roles ? { roles } : {}),
      message: 'Task collaboration access required',
      missing: 'Task not found',
    });
    return task;
  }

  private async requireTaskWriteAccess(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskDocument> {
    const task = await this.requireTaskAccess(taskId, userId, taskWriteRoles);
    if (task.archived) throw new ForbiddenError('Archived tasks cannot be modified');
    return task;
  }

  private async requireOwnComment(
    commentId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<{ comment: CommentDocument; task: TaskDocument }> {
    const comment = await this.comments.findById(commentId);
    if (!comment) throw new NotFoundError('Comment not found');
    const task = await this.requireTaskWriteAccess(comment.taskId, userId);
    if (!comment.authorId.equals(userId))
      throw new ForbiddenError('Only the comment author can change this comment');
    return { comment, task };
  }

  private async recordTaskActivity(
    task: TaskDocument,
    userId: Types.ObjectId,
    action: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.activities.create({
      workspaceId: task.workspaceId,
      projectId: task.projectId,
      boardId: task.boardId,
      taskId: task._id,
      userId,
      action,
      metadata,
    });
  }

  private toCommentSummary(comment: CommentDocument): TaskCommentSummary {
    return {
      id: comment.id,
      taskId: comment.taskId.toString(),
      parentCommentId: comment.parentCommentId?.toString() ?? null,
      authorId: comment.authorId.toString(),
      content: comment.content,
      mentionedUserIds: comment.mentionedUserIds.map((id) => id.toString()),
      editedAt: comment.editedAt?.toISOString() ?? null,
      createdAt: comment.createdAt.toISOString(),
      updatedAt: comment.updatedAt.toISOString(),
    };
  }

  private toActivitySummary(activity: TaskActivityDocument): TaskActivitySummary {
    return {
      id: activity.id,
      workspaceId: activity.workspaceId.toString(),
      projectId: activity.projectId.toString(),
      boardId: activity.boardId.toString(),
      taskId: activity.taskId.toString(),
      userId: activity.userId.toString(),
      action: activity.action,
      metadata: activity.metadata as Record<string, unknown>,
      createdAt: activity.createdAt.toISOString(),
    };
  }
}
