import type { ColumnSummary, ProjectBoard, WorkspaceRole } from '@pm/types';
import type { Types } from 'mongoose';
import type { ProjectDocument } from '../../projects/models/project.model.js';
import { toProjectSummary } from '../../projects/project-summary.js';
import { ProjectRepository } from '../../projects/repositories/project.repository.js';
import { TaskModel } from '../../tasks/models/task.model.js';
import { TaskRepository } from '../../tasks/repositories/task.repository.js';
import { toTaskSummary } from '../../tasks/task-summary.js';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import { ConflictError, NotFoundError } from '../../../utils/app-error.js';
import { requireProjectAccess } from '../../../utils/workspace-access.js';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { isDoneColumn } from '../done-column.js';
import type { BoardDocument } from '../models/board.model.js';
import type { ColumnDocument } from '../models/column.model.js';
import { BoardRepository, ColumnRepository } from '../repositories/board.repository.js';
import type { CreateColumnInput, UpdateColumnInput } from '../validation/board.validation.js';

const boardWriteRoles = new Set<WorkspaceRole>(['owner', 'admin', 'manager']);
const defaultColumns = [
  { name: 'Todo', color: '#64748b', done: false },
  { name: 'In Progress', color: '#3b82f6', done: false },
  { name: 'Review', color: '#f59e0b', done: false },
  { name: 'Done', color: '#22c55e', done: true },
] as const;

export class BoardService {
  public constructor(
    private readonly boards = new BoardRepository(),
    private readonly columns = new ColumnRepository(),
    private readonly projects = new ProjectRepository(),
    private readonly workspaces = new WorkspaceRepository(),
    private readonly tasks = new TaskRepository(),
  ) {}

  /**
   * Everything a board shows. Every project has one board; older ones may have several, or none yet.
   * Each trip to the database can take a quarter of a second, so this asks side by side: two trips.
   */
  public async getProjectBoard(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<ProjectBoard> {
    const [project, existing] = await Promise.all([
      this.projects.findById(projectId),
      this.boards.findByProject(projectId),
    ]);
    if (!project) throw new NotFoundError('Project not found');
    const checkAccess = () =>
      requireProjectAccess(this.workspaces, project.workspaceId, userId, project);
    if (!existing) await checkAccess();
    const board = existing ?? (await this.createBoard(project));
    const [columns, tasks] = await Promise.all([
      this.columns.listByBoard(board._id),
      this.tasks.listByBoard(board._id),
      checkAccess(),
    ]);
    return {
      id: board.id,
      workspaceId: board.workspaceId.toString(),
      projectId: board.projectId.toString(),
      project: toProjectSummary(project),
      columns: columns.map((column) => this.toColumnSummary(column)),
      tasks: tasks.map(toTaskSummary),
    };
  }

  public async createBoard(project: ProjectDocument): Promise<BoardDocument> {
    const board = await this.boards.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      name: project.name,
      isDefault: true,
      createdBy: project.createdBy,
    });
    await this.columns.insertMany(
      defaultColumns.map((column, order) => ({ boardId: board._id, ...column, order })),
    );
    return board;
  }

  public async createColumn(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CreateColumnInput,
  ): Promise<ColumnSummary> {
    const board = await this.requireBoardWriteAccess(boardId, userId);
    const order = await this.columns.nextOrder(boardId);
    const column = await this.columns.create({
      boardId,
      name: input.name,
      color: input.color ?? null,
      limit: input.limit ?? null,
      done: isDoneColumn({ done: input.done ?? null, name: input.name }),
      order,
    });
    const summary = this.toColumnSummary(column);
    realtimeService.emitMutation({
      resource: 'column',
      action: 'created',
      workspaceId: board.workspaceId.toString(),
      projectId: board.projectId.toString(),
      boardId: board.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async listColumns(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<ColumnSummary[]> {
    const [columns] = await Promise.all([
      this.columns.listByBoard(boardId),
      this.requireBoardAccess(boardId, userId),
    ]);
    return columns.map((column) => this.toColumnSummary(column));
  }

  public async updateColumn(
    columnId: Types.ObjectId,
    userId: Types.ObjectId,
    input: UpdateColumnInput,
  ): Promise<ColumnSummary> {
    const { board, column } = await this.requireColumnWriteAccess(columnId, userId);
    // A new name can make a column a done one, but renaming "Done" to "Shipped" keeps it one. A
    // column that was called "Done" already and was set to not done stays that way.
    const soundsDone = (name: string) => isDoneColumn({ done: null, name });
    const done =
      input.done ??
      (isDoneColumn(column) || (!soundsDone(column.name) && soundsDone(input.name ?? column.name)));
    const updated = await this.columns.update(columnId, { ...input, done });
    if (!updated) throw new NotFoundError('Column not found');
    const summary = this.toColumnSummary(updated);
    realtimeService.emitMutation({
      resource: 'column',
      action: 'updated',
      workspaceId: board.workspaceId.toString(),
      projectId: board.projectId.toString(),
      boardId: board.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async deleteColumn(columnId: Types.ObjectId, userId: Types.ObjectId): Promise<void> {
    const { board, column } = await this.requireColumnWriteAccess(columnId, userId);
    if (await TaskModel.exists({ columnId, archived: false }))
      throw new ConflictError('Move or archive the tasks in this column first');
    await this.columns.update(columnId, { archived: true });
    realtimeService.emitMutation({
      resource: 'column',
      action: 'deleted',
      workspaceId: board.workspaceId.toString(),
      projectId: board.projectId.toString(),
      boardId: board.id,
      actorId: userId.toString(),
      data: { columnId: column.id },
    });
  }

  private async requireBoardAccess(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
    roles?: ReadonlySet<WorkspaceRole>,
  ): Promise<BoardDocument> {
    const board = await this.boards.findById(boardId);
    if (!board) throw new NotFoundError('Board not found');
    const project = this.projects.findById(board.projectId);
    await requireProjectAccess(this.workspaces, board.workspaceId, userId, project, {
      ...(roles ? { roles } : {}),
      message: 'Board manager access required',
      missing: 'Board not found',
    });
    return board;
  }

  private requireBoardWriteAccess(
    boardId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<BoardDocument> {
    return this.requireBoardAccess(boardId, userId, boardWriteRoles);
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

  private toColumnSummary(column: ColumnDocument): ColumnSummary {
    return {
      id: column.id,
      boardId: column.boardId.toString(),
      name: column.name,
      color: column.color ?? null,
      order: column.order,
      limit: column.limit ?? null,
      done: isDoneColumn(column),
      archived: column.archived,
      createdAt: column.createdAt.toISOString(),
      updatedAt: column.updatedAt.toISOString(),
    };
  }
}
