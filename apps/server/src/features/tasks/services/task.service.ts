import type {
  NotificationType,
  OpenCard,
  SubtaskSummary,
  TaskSummary,
  WorkspaceRole,
} from '@pm/types';
import { Types } from 'mongoose';
import type { BoardDocument } from '../../boards/models/board.model.js';
import type { ColumnDocument } from '../../boards/models/column.model.js';
import { BoardRepository, ColumnRepository } from '../../boards/repositories/board.repository.js';
import { ProjectRepository } from '../../projects/repositories/project.repository.js';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../../utils/app-error.js';
import {
  canSeeProject,
  requireProjectAccess,
  requireWorkspaceMembership,
} from '../../../utils/workspace-access.js';
import type { ProjectDocument } from '../../projects/models/project.model.js';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { notificationService } from '../../notifications/services/notification.service.js';
import type { SubtaskDocument } from '../models/subtask.model.js';
import type { TaskDocument } from '../models/task.model.js';
import { listOpenCards } from '../open-cards.js';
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
// ponytail: the newest ones only; add pages when a team has to look further back.
const maxArchived = 200;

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
    const [column, order] = await Promise.all([
      this.columns.findById(columnId),
      this.tasks.nextOrder(columnId),
    ]);
    if (!column) throw new NotFoundError('Column not found');
    const board = await this.boards.findById(column.boardId);
    if (!board) throw new NotFoundError('Board not found');
    // Asked together, but access decides first: the rest only counts for someone who may write.
    const [project, canAssign] = await Promise.all([
      this.requireProject(board, userId, 'Column not found', taskWriteRoles),
      this.loadAssignees(board.workspaceId, input.assigneeIds),
    ]);
    this.ensureColumnActive(column);
    if (project.status === 'archived')
      throw new ForbiddenError('Archived projects cannot be modified');
    canAssign(project);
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
    await Promise.all([
      this.recordTaskActivity(task, userId, 'task.created', { title: task.title }),
      this.notify(task, userId, 'task_assigned'),
    ]);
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

  /** What someone still has to do in a workspace, from every project they may see. */
  public async listMyCards(
    workspaceId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<OpenCard[]> {
    const [membership, projects] = await Promise.all([
      requireWorkspaceMembership(this.workspaces, workspaceId, userId),
      this.projects.listByWorkspace(workspaceId),
    ]);
    const visible = projects.filter(
      (project) => project.status === 'active' && canSeeProject(membership, project),
    );
    return listOpenCards(
      visible.map((project) => project._id),
      userId,
    );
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
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundError('Task not found');
    const previous = new Set(task.assigneeIds.map((id) => id.toString()));
    const newColumnId =
      input.columnId && input.columnId !== task.columnId.toString()
        ? new Types.ObjectId(input.columnId)
        : null;
    // Asked together, but access decides first: the rest only counts for someone who may write.
    const [project, canAssign, column, order] = await Promise.all([
      this.requireProject(task, userId, 'Task not found', taskWriteRoles),
      // Only new assignees are checked, so tasks still held by someone who left stay editable.
      this.loadAssignees(
        task.workspaceId,
        (input.assigneeIds ?? []).filter((id) => !previous.has(id)),
      ),
      newColumnId && this.columns.findById(newColumnId),
      newColumnId && this.tasks.nextOrder(newColumnId),
    ]);
    this.ensureTaskActive(task);
    canAssign(project);
    const update = this.toTaskUpdate(input);

    if (newColumnId) {
      if (!column) throw new NotFoundError('Column not found');
      if (column.boardId.toString() !== task.boardId.toString()) {
        throw new BadRequestError('Task can only move within its board');
      }
      this.ensureColumnActive(column);
      update.columnId = newColumnId;
      update.order = order;
    }

    const updated = await this.tasks.update(taskId, update);
    if (!updated) throw new NotFoundError('Task not found');
    // Without new assignees in this edit nobody is told: a difference is then a teammate's doing.
    const next = new Set((input.assigneeIds ? updated : task).assigneeIds.map(String));
    await Promise.all([
      this.recordTaskActivity(updated, userId, 'task.updated', { fields: Object.keys(input) }),
      this.notify(
        updated,
        userId,
        'task_assigned',
        updated.assigneeIds.filter((id) => next.has(id.toString()) && !previous.has(id.toString())),
      ),
      this.notify(
        updated,
        userId,
        'task_unassigned',
        task.assigneeIds.filter((id) => !next.has(id.toString())),
      ),
    ]);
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
    await Promise.all([
      this.recordTaskActivity(updated, userId, 'task.archived', {}),
      this.notify(updated, userId, 'task_archived'),
    ]);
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

  public async listArchivedTasks(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskSummary[]> {
    const [tasks] = await Promise.all([
      this.tasks.listArchived(boardId, maxArchived),
      this.requireBoardAccess(boardId, userId),
    ]);
    return tasks.map(toTaskSummary);
  }

  public async restoreTask(taskId: Types.ObjectId, userId: Types.ObjectId): Promise<TaskSummary> {
    const task = await this.requireTaskWriteAccess(taskId, userId);
    if (!task.archived) return toTaskSummary(task);
    // Its column may have been archived since. Then it goes to the first one, and not out of sight.
    const columns = (await this.columns.listByBoard(task.boardId)).filter((item) => !item.archived);
    const column = columns.find((item) => item._id.equals(task.columnId)) ?? columns[0];
    if (!column) throw new BadRequestError('Add a column to the board first');
    const updated = await this.tasks.update(taskId, {
      archived: false,
      status: 'open',
      // Its place was in the old column, so in another one it goes to the end.
      ...(column._id.equals(task.columnId)
        ? {}
        : { columnId: column._id, order: await this.tasks.nextOrder(column._id) }),
    });
    if (!updated) throw new NotFoundError('Task not found');
    await Promise.all([
      this.recordTaskActivity(updated, userId, 'task.restored', {}),
      this.notify(updated, userId, 'task_restored'),
    ]);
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
      this.requireBoardAccess(boardId, userId, taskWriteRoles),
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

    const tasksById = new Map(boardTasks.map((task) => [task.id as string, task]));
    const places = input.columns.flatMap((column) =>
      column.taskIds.map((taskId, order) => {
        const task = tasksById.get(taskId);
        if (!task) throw new NotFoundError('Task not found in board');
        const moved = task.columnId.toString() !== column.columnId;
        return { task, columnId: new Types.ObjectId(column.columnId), order, moved };
      }),
    );

    // Cards already in place are left alone, so a teammate's change to them meanwhile survives.
    await this.tasks.place(
      places.filter(({ task, order, moved }) => moved || task.order !== order),
    );
    const [reordered] = await Promise.all([
      this.tasks.listByBoard(board._id),
      ...places
        .filter(({ moved }) => moved)
        .flatMap(({ task, columnId, order }) => [
          this.recordTaskActivity(task, userId, 'task.moved', {
            columnId: columnId.toString(),
            order,
          }),
          this.notify(task, userId, 'task_moved'),
        ]),
    ]);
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
    const [task, order] = await Promise.all([
      this.requireTaskWriteAccess(taskId, userId),
      this.subtasks.nextOrder(taskId),
    ]);
    this.ensureTaskActive(task);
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

  /** Looks people up now, and returns the check to run once it is clear who is asking. */
  private async loadAssignees(
    workspaceId: Types.ObjectId,
    userIds: string[],
  ): Promise<(project: ProjectDocument) => void> {
    const unique = [...new Set(userIds)].map((id) => new Types.ObjectId(id));
    const members = await this.workspaces.findActiveMembers(workspaceId, unique);
    return (project) => {
      const able = members.filter((member) => canSeeProject(member, project));
      if (able.length !== unique.length)
        throw new BadRequestError('Assignees must be members who can see this project');
    };
  }

  private async notify(
    task: TaskDocument,
    actorId: Types.ObjectId,
    type: NotificationType,
    recipients: Types.ObjectId[] = task.assigneeIds,
  ): Promise<void> {
    await Promise.all(
      recipients.map((userId) =>
        notificationService.create({
          userId,
          workspaceId: task.workspaceId,
          projectId: task.projectId,
          taskId: task._id,
          actorId,
          type,
          taskTitle: task.title,
        }),
      ),
    );
  }

  /** The project of a board or card, for someone who may see it, and has one of `roles` if given. */
  private requireProject(
    { workspaceId, projectId }: Pick<TaskDocument, 'workspaceId' | 'projectId'>,
    userId: Types.ObjectId,
    missing: string,
    roles?: ReadonlySet<WorkspaceRole>,
  ): Promise<ProjectDocument> {
    const project = this.projects.findById(projectId);
    return requireProjectAccess(this.workspaces, workspaceId, userId, project, {
      ...(roles ? { roles } : {}),
      message: 'Task write access required',
      missing,
    });
  }

  private async requireBoardAccess(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
    roles?: ReadonlySet<WorkspaceRole>,
  ): Promise<BoardDocument> {
    const board = await this.boards.findById(boardId);
    if (!board) throw new NotFoundError('Board not found');
    await this.requireProject(board, userId, 'Board not found', roles);
    return board;
  }

  private async requireTaskAccess(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
    roles?: ReadonlySet<WorkspaceRole>,
  ): Promise<TaskDocument> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundError('Task not found');
    await this.requireProject(task, userId, 'Task not found', roles);
    return task;
  }

  private requireTaskWriteAccess(
    taskId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TaskDocument> {
    return this.requireTaskAccess(taskId, userId, taskWriteRoles);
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
