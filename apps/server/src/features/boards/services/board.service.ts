import type { BoardSummary, ColumnSummary, WorkspaceRole } from '@pm/types';
import type { Types } from 'mongoose';
import type { ProjectDocument } from '../../projects/models/project.model.js';
import { ProjectRepository } from '../../projects/repositories/project.repository.js';
import { TaskModel } from '../../tasks/models/task.model.js';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import { ConflictError, NotFoundError } from '../../../utils/app-error.js';
import {
  requireWorkspaceMembership,
  requireWorkspaceRole,
} from '../../../utils/workspace-access.js';
import { realtimeService } from '../../../sockets/realtime.service.js';
import type { BoardDocument } from '../models/board.model.js';
import type { ColumnDocument } from '../models/column.model.js';
import { BoardRepository, ColumnRepository } from '../repositories/board.repository.js';
import type { CreateColumnInput, UpdateColumnInput } from '../validation/board.validation.js';

const boardWriteRoles = new Set<WorkspaceRole>(['owner', 'admin', 'manager']);
const defaultColumns = [
  { name: 'Todo', color: '#64748b' },
  { name: 'In Progress', color: '#3b82f6' },
  { name: 'Review', color: '#f59e0b' },
  { name: 'Done', color: '#22c55e' },
] as const;

export class BoardService {
  public constructor(
    private readonly boards = new BoardRepository(),
    private readonly columns = new ColumnRepository(),
    private readonly projects = new ProjectRepository(),
    private readonly workspaces = new WorkspaceRepository(),
  ) {}

  /** Every project has one board. Older projects may have several, or none yet. */
  public async getProjectBoard(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<BoardSummary> {
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundError('Project not found');
    await requireWorkspaceMembership(this.workspaces, project.workspaceId, userId);
    const board = (await this.boards.findByProject(projectId)) ?? (await this.createBoard(project));
    return this.toBoardSummary(board);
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
    await this.requireBoardAccess(boardId, userId);
    const columns = await this.columns.listByBoard(boardId);
    return columns.map((column) => this.toColumnSummary(column));
  }

  public async updateColumn(
    columnId: Types.ObjectId,
    userId: Types.ObjectId,
    input: UpdateColumnInput,
  ): Promise<ColumnSummary> {
    const { board } = await this.requireColumnWriteAccess(columnId, userId);
    const updated = await this.columns.update(columnId, input);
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
      boardWriteRoles,
      'Board manager access required',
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

  private toBoardSummary(board: BoardDocument): BoardSummary {
    return {
      id: board.id,
      workspaceId: board.workspaceId.toString(),
      projectId: board.projectId.toString(),
    };
  }

  private toColumnSummary(column: ColumnDocument): ColumnSummary {
    return {
      id: column.id,
      boardId: column.boardId.toString(),
      name: column.name,
      color: column.color ?? null,
      order: column.order,
      limit: column.limit ?? null,
      archived: column.archived,
      createdAt: column.createdAt.toISOString(),
      updatedAt: column.updatedAt.toISOString(),
    };
  }
}
