import type { SubtaskSummary, TaskSummary, WorkspaceRole } from '@pm/types';
import { Types } from 'mongoose';
import type { BoardDocument } from '../../boards/models/board.model.js';
import type { ColumnDocument } from '../../boards/models/column.model.js';
import { BoardRepository, ColumnRepository } from '../../boards/repositories/board.repository.js';
import { ProjectRepository } from '../../projects/repositories/project.repository.js';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../../utils/app-error.js';
import {
  requireWorkspaceMembership,
  requireWorkspaceRole,
} from '../../../utils/workspace-access.js';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { notificationService } from '../../notifications/services/notification.service.js';
import type { SubtaskDocument } from '../models/subtask.model.js';
import type { TaskDocument } from '../models/task.model.js';
import { toTaskSummary } from '../task-summary.js';
import { SubtaskRepository, TaskRepository } from '../repositories/task.repository.js';
import { TaskActivityRepository } from '../repositories/task-collaboration.repository.js';
import type {
  CreateSubtaskInput,
  CreateTaskInput,
  ReorderTasksInput,
  UpdateSubtaskInput,
  UpdateTaskInput,
} from '../validation/task.validation.js';

const taskWriteRoles = new Set<WorkspaceRole>(['owner', 'admin', 'manager', 'member']);

export class TaskService {
  public constructor(
    private readonly tasks = new TaskRepository(),
    private readonly subtasks = new SubtaskRepository(),
    private readonly boards = new BoardRepository(),
    private readonly columns = new ColumnRepository(),
    private readonly projects = new ProjectRepository(),
    private readonly workspaces = new WorkspaceRepository(),
    private readonly taskActivity = new TaskActivityRepository(),
  ) {}

  public async createTask(
    columnId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CreateTaskInput,
  ): Promise<TaskSummary> {
    const { board, column } = await this.requireColumnWriteAccess(columnId, userId);
    this.ensureColumnActive(column);
    const [order] = await Promise.all([
      this.tasks.nextOrder(columnId),
      this.requireProject(board.projectId),
      this.requireAssignableMembers(board.workspaceId, input.assigneeIds),
    ]);
    const number = await this.projects.reserveTaskNumbers(board.projectId);
    const task = await this.tasks.create({
      workspaceId: board.workspaceId,
      projectId: board.projectId,
      boardId: board._id,
      columnId,
      title: input.title,
      description: input.description ?? null,
      order,
      number,
      priority: input.priority,
      status: input.status,
      assigneeIds: input.assigneeIds.map((id) => new Types.ObjectId(id)),
      reporterId: userId,
      labels: input.labels,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      createdBy: userId,
    });
    await this.recordTaskActivity(task, userId, 'task.created', { title: task.title });
    await Promise.all(
      task.assigneeIds.map((assigneeId) =>
        notificationService.create({
          userId: assigneeId,
          workspaceId: task.workspaceId,
          projectId: task.projectId,
          taskId: task._id,
          actorId: userId,
          type: 'task_assigned',
          taskTitle: task.title,
        }),
      ),
    );
    const summary = toTaskSummary(task);
    realtimeService.emitMutation({
      resource: 'task',
      action: 'created',
      workspaceId: summary.workspaceId,
      projectId: summary.projectId,
      boardId: summary.boardId,
      taskId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async listBoardTasks(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskSummary[]> {
    const [tasks] = await Promise.all([
      this.tasks.listByBoard(boardId),
      this.requireBoardAccess(boardId, userId),
    ]);
    return tasks.map(toTaskSummary);
  }

  public async listTasks(columnId: Types.ObjectId, userId: Types.ObjectId): Promise<TaskSummary[]> {
    const column = await this.columns.findById(columnId);
    if (!column) throw new NotFoundError('Column not found');
    await this.requireBoardAccess(column.boardId, userId);
    const tasks = await this.tasks.listByColumn(columnId);
    return tasks.map(toTaskSummary);
  }

  public async getTask(taskId: Types.ObjectId, userId: Types.ObjectId): Promise<TaskSummary> {
    const task = await this.requireTaskAccess(taskId, userId);
    return toTaskSummary(task);
  }

  public async updateTask(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
    input: UpdateTaskInput,
  ): Promise<TaskSummary> {
    const task = await this.requireTaskWriteAccess(taskId, userId);
    this.ensureTaskActive(task);
    if (input.assigneeIds) {
      // Only new assignees are checked, so tasks still held by someone who left stay editable.
      const current = new Set(task.assigneeIds.map((id) => id.toString()));
      await this.requireAssignableMembers(
        task.workspaceId,
        input.assigneeIds.filter((id) => !current.has(id)),
      );
    }
    const update = this.toTaskUpdate(input);

    if (input.columnId && input.columnId !== task.columnId.toString()) {
      const column = await this.columns.findById(new Types.ObjectId(input.columnId));
      if (!column) throw new NotFoundError('Column not found');
      if (column.boardId.toString() !== task.boardId.toString()) {
        throw new BadRequestError('Task can only move within its board');
      }
      this.ensureColumnActive(column);
      update.columnId = column._id;
      update.order = await this.tasks.nextOrder(column._id);
    }

    const updated = await this.tasks.update(taskId, update);
    if (!updated) throw new NotFoundError('Task not found');
    await this.recordTaskActivity(updated, userId, 'task.updated', { fields: Object.keys(input) });
    if (input.assigneeIds !== undefined) {
      const previous = new Set(task.assigneeIds.map((id) => id.toString()));
      const next = new Set(updated.assigneeIds.map((id) => id.toString()));
      await Promise.all([
        ...updated.assigneeIds
          .filter((id) => !previous.has(id.toString()))
          .map((assigneeId) =>
            notificationService.create({
              userId: assigneeId,
              workspaceId: updated.workspaceId,
              projectId: updated.projectId,
              taskId: updated._id,
              actorId: userId,
              type: 'task_assigned',
              taskTitle: updated.title,
            }),
          ),
        ...task.assigneeIds
          .filter((id) => !next.has(id.toString()))
          .map((assigneeId) =>
            notificationService.create({
              userId: assigneeId,
              workspaceId: updated.workspaceId,
              projectId: updated.projectId,
              taskId: updated._id,
              actorId: userId,
              type: 'task_unassigned',
              taskTitle: updated.title,
            }),
          ),
      ]);
    }
    const summary = toTaskSummary(updated);
    realtimeService.emitMutation({
      resource: 'task',
      action: input.columnId ? 'moved' : 'updated',
      workspaceId: summary.workspaceId,
      projectId: summary.projectId,
      boardId: summary.boardId,
      taskId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async archiveTask(taskId: Types.ObjectId, userId: Types.ObjectId): Promise<TaskSummary> {
    const task = await this.requireTaskWriteAccess(taskId, userId);
    if (task.archived) return toTaskSummary(task);
    const updated = await this.tasks.update(taskId, { archived: true, status: 'archived' });
    if (!updated) throw new NotFoundError('Task not found');
    await this.recordTaskActivity(updated, userId, 'task.archived', {});
    await Promise.all(
      updated.assigneeIds.map((assigneeId) =>
        notificationService.create({
          userId: assigneeId,
          workspaceId: updated.workspaceId,
          projectId: updated.projectId,
          taskId: updated._id,
          actorId: userId,
          type: 'task_archived',
          taskTitle: updated.title,
        }),
      ),
    );
    const summary = toTaskSummary(updated);
    realtimeService.emitMutation({
      resource: 'task',
      action: 'archived',
      workspaceId: summary.workspaceId,
      projectId: summary.projectId,
      boardId: summary.boardId,
      taskId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async restoreTask(taskId: Types.ObjectId, userId: Types.ObjectId): Promise<TaskSummary> {
    const task = await this.requireTaskWriteAccess(taskId, userId);
    if (!task.archived) return toTaskSummary(task);
    const updated = await this.tasks.update(taskId, { archived: false, status: 'open' });
    if (!updated) throw new NotFoundError('Task not found');
    await this.recordTaskActivity(updated, userId, 'task.restored', {});
    await Promise.all(
      updated.assigneeIds.map((assigneeId) =>
        notificationService.create({
          userId: assigneeId,
          workspaceId: updated.workspaceId,
          projectId: updated.projectId,
          taskId: updated._id,
          actorId: userId,
          type: 'task_restored',
          taskTitle: updated.title,
        }),
      ),
    );
    const summary = toTaskSummary(updated);
    realtimeService.emitMutation({
      resource: 'task',
      action: 'restored',
      workspaceId: summary.workspaceId,
      projectId: summary.projectId,
      boardId: summary.boardId,
      taskId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async reorderTasks(
    userId: Types.ObjectId,
    input: ReorderTasksInput,
  ): Promise<TaskSummary[]> {
    const boardId = new Types.ObjectId(input.boardId);
    const [boardColumns, boardTasks, board] = await Promise.all([
      this.columns.listByBoard(boardId),
      this.tasks.listByBoard(boardId),
      this.requireBoardWriteAccess(boardId, userId),
    ]);
    const activeColumnIds = new Set(
      boardColumns.filter((column) => !column.archived).map((column) => column.id),
    );
    const suppliedColumnIds = new Set(input.columns.map((column) => column.columnId));

    for (const columnId of suppliedColumnIds) {
      if (!activeColumnIds.has(columnId)) throw new NotFoundError('Column not found in board');
    }

    const allTaskIds = input.columns.flatMap((column) => column.taskIds);
    if (new Set(allTaskIds).size !== allTaskIds.length) {
      throw new BadRequestError('Task reorder cannot contain duplicate task ids');
    }

    const boardTaskIds = new Set(boardTasks.map((task) => task.id));
    if (allTaskIds.some((taskId) => !boardTaskIds.has(taskId))) {
      throw new NotFoundError('Task not found in board');
    }

    await Promise.all(
      input.columns.flatMap((column) =>
        column.taskIds.map(async (taskId, order) => {
          const task = boardTasks.find((item) => item.id === taskId);
          if (!task) throw new NotFoundError('Task not found in board');
          const targetColumnId = new Types.ObjectId(column.columnId);
          await this.tasks.update(new Types.ObjectId(taskId), {
            columnId: targetColumnId,
            order,
          });
        }),
      ),
    );
    const reordered = await this.tasks.listByBoard(board._id);
    const previousColumns = new Map(boardTasks.map((task) => [task.id, task.columnId.toString()]));
    const moved = reordered.filter(
      (task) => previousColumns.get(task.id) !== task.columnId.toString(),
    );
    await Promise.all(
      moved.flatMap((task) => [
        this.recordTaskActivity(task, userId, 'task.moved', {
          columnId: task.columnId.toString(),
          order: task.order,
        }),
        ...task.assigneeIds.map((assigneeId) =>
          notificationService.create({
            userId: assigneeId,
            workspaceId: task.workspaceId,
            projectId: task.projectId,
            taskId: task._id,
            actorId: userId,
            type: 'task_moved',
            taskTitle: task.title,
          }),
        ),
      ]),
    );
    const summaries = reordered.map(toTaskSummary);
    realtimeService.emitMutation({
      resource: 'task',
      action: 'reordered',
      workspaceId: board.workspaceId.toString(),
      projectId: board.projectId.toString(),
      boardId: board.id,
      actorId: userId.toString(),
      data: summaries,
    });
    return summaries;
  }

  public async deleteTask(taskId: Types.ObjectId, userId: Types.ObjectId): Promise<void> {
    await this.archiveTask(taskId, userId);
  }

  public async createSubtask(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CreateSubtaskInput,
  ): Promise<SubtaskSummary> {
    const task = await this.requireTaskWriteAccess(taskId, userId);
    this.ensureTaskActive(task);
    const order = await this.subtasks.nextOrder(taskId);
    const subtask = await this.subtasks.create({
      taskId,
      title: input.title,
      completed: input.completed,
      order,
    });
    this.emitSubtaskChange(task, userId);
    return this.toSubtaskSummary(subtask);
  }

  public async listSubtasks(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<SubtaskSummary[]> {
    const [subtasks] = await Promise.all([
      this.subtasks.listByTask(taskId),
      this.requireTaskAccess(taskId, userId),
    ]);
    return subtasks.map((subtask) => this.toSubtaskSummary(subtask));
  }

  public async updateSubtask(
    subtaskId: Types.ObjectId,
    userId: Types.ObjectId,
    input: UpdateSubtaskInput,
  ): Promise<SubtaskSummary> {
    const { task } = await this.requireSubtaskWriteAccess(subtaskId, userId);
    this.ensureTaskActive(task);
    const updated = await this.subtasks.update(subtaskId, input);
    if (!updated) throw new NotFoundError('Subtask not found');
    this.emitSubtaskChange(task, userId);
    return this.toSubtaskSummary(updated);
  }

  public async deleteSubtask(subtaskId: Types.ObjectId, userId: Types.ObjectId): Promise<void> {
    const { task } = await this.requireSubtaskWriteAccess(subtaskId, userId);
    await this.subtasks.delete(subtaskId);
    this.emitSubtaskChange(task, userId);
  }

  private emitSubtaskChange(task: TaskDocument, userId: Types.ObjectId): void {
    realtimeService.emitMutation({
      resource: 'task',
      action: 'updated',
      workspaceId: task.workspaceId.toString(),
      projectId: task.projectId.toString(),
      boardId: task.boardId.toString(),
      taskId: task.id,
      actorId: userId.toString(),
    });
  }

  private async requireAssignableMembers(
    workspaceId: Types.ObjectId,
    assigneeIds: string[],
  ): Promise<void> {
    const unique = [...new Set(assigneeIds)].map((id) => new Types.ObjectId(id));
    const members = await this.workspaces.filterActiveMemberIds(workspaceId, unique);
    if (members.length !== unique.length)
      throw new BadRequestError('Assignees must be active members of this workspace');
  }

  private async requireProject(projectId: Types.ObjectId) {
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundError('Project not found');
    if (project.status === 'archived')
      throw new ForbiddenError('Archived projects cannot be modified');
    return project;
  }

  private async requireBoardAccess(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<BoardDocument> {
    const board = await this.boards.findById(boardId);
    if (!board) throw new NotFoundError('Board not found');
    await requireWorkspaceMembership(this.workspaces, board.workspaceId, userId);
    return board;
  }

  private async requireBoardWriteAccess(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<BoardDocument> {
    const board = await this.boards.findById(boardId);
    if (!board) throw new NotFoundError('Board not found');
    await requireWorkspaceRole(
      this.workspaces,
      board.workspaceId,
      userId,
      taskWriteRoles,
      'Task write access required',
    );
    return board;
  }

  private async requireColumnWriteAccess(
    columnId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<{ board: BoardDocument; column: ColumnDocument }> {
    const column = await this.columns.findById(columnId);
    if (!column) throw new NotFoundError('Column not found');
    const board = await this.requireBoardWriteAccess(column.boardId, userId);
    return { board, column };
  }

  private async requireTaskAccess(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskDocument> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundError('Task not found');
    await requireWorkspaceMembership(this.workspaces, task.workspaceId, userId);
    return task;
  }

  private async requireTaskWriteAccess(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskDocument> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundError('Task not found');
    await requireWorkspaceRole(
      this.workspaces,
      task.workspaceId,
      userId,
      taskWriteRoles,
      'Task write access required',
    );
    return task;
  }

  private async requireSubtaskWriteAccess(
    subtaskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<{ task: TaskDocument; subtask: SubtaskDocument }> {
    const subtask = await this.subtasks.findById(subtaskId);
    if (!subtask) throw new NotFoundError('Subtask not found');
    const task = await this.requireTaskWriteAccess(subtask.taskId, userId);
    return { task, subtask };
  }

  private ensureColumnActive(column: ColumnDocument): void {
    if (column.archived) throw new ForbiddenError('Archived columns cannot be modified');
  }

  private ensureTaskActive(task: TaskDocument): void {
    if (task.archived) throw new ForbiddenError('Archived tasks cannot be modified');
  }

  private toTaskUpdate(input: UpdateTaskInput): Record<string, unknown> {
    const update: Record<string, unknown> = {};
    if (input.title !== undefined) update.title = input.title;
    if (input.description !== undefined) update.description = input.description;
    if (input.priority !== undefined) update.priority = input.priority;
    if (input.status !== undefined) update.status = input.status;
    if (input.assigneeIds !== undefined)
      update.assigneeIds = input.assigneeIds.map((id) => new Types.ObjectId(id));
    if (input.labels !== undefined) update.labels = input.labels;
    if (input.dueDate !== undefined)
      update.dueDate = input.dueDate ? new Date(input.dueDate) : null;
    if (input.status === 'archived') update.archived = true;
    return update;
  }

  private async recordTaskActivity(
    task: TaskDocument,
    userId: Types.ObjectId,
    action: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.taskActivity.create({
      workspaceId: task.workspaceId,
      projectId: task.projectId,
      boardId: task.boardId,
      taskId: task._id,
      userId,
      action,
      metadata,
    });
  }

  private toSubtaskSummary(subtask: SubtaskDocument): SubtaskSummary {
    return {
      id: subtask.id,
      taskId: subtask.taskId.toString(),
      title: subtask.title,
      completed: subtask.completed,
      order: subtask.order,
      createdAt: subtask.createdAt.toISOString(),
      updatedAt: subtask.updatedAt.toISOString(),
    };
  }
}

export const taskService = new TaskService();
