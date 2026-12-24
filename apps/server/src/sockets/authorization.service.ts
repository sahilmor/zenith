import { Types } from 'mongoose';
import { BoardRepository } from '../features/boards/repositories/board.repository.js';
import { ProjectRepository } from '../features/projects/repositories/project.repository.js';
import { TaskRepository } from '../features/tasks/repositories/task.repository.js';
import { WorkspaceRepository } from '../features/workspaces/repositories/workspace.repository.js';
import { AppError } from '../utils/app-error.js';
import { requireProjectAccess, requireWorkspaceMembership } from '../utils/workspace-access.js';
import type { RealtimeRoomScope } from './socket.types.js';

interface Place {
  readonly workspaceId: Types.ObjectId;
  readonly projectId?: Types.ObjectId;
  /** Only for a card. */
  readonly boardId?: Types.ObjectId;
}

export class SocketAuthorizationService {
  public constructor(
    private readonly workspaces = new WorkspaceRepository(),
    private readonly projects = new ProjectRepository(),
    private readonly boards = new BoardRepository(),
    private readonly tasks = new TaskRepository(),
  ) {}

  /** What a room belongs to, for someone who may be in it. Null for everyone else. */
  public async authorize(
    scope: RealtimeRoomScope,
    id: string,
    userId: Types.ObjectId,
  ): Promise<Place | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    const place = await this.locate(scope, new Types.ObjectId(id));
    if (!place) return null;
    const { workspaceId, projectId } = place;
    try {
      if (projectId) {
        const project = this.projects.findById(projectId);
        await requireProjectAccess(this.workspaces, workspaceId, userId, project);
      } else await requireWorkspaceMembership(this.workspaces, workspaceId, userId);
      return place;
    } catch (error) {
      if (error instanceof AppError) return null;
      throw error;
    }
  }

  private async locate(scope: RealtimeRoomScope, id: Types.ObjectId): Promise<Place | null> {
    if (scope === 'workspace') return { workspaceId: id };
    if (scope === 'project') {
      const project = await this.projects.findById(id);
      return project && { workspaceId: project.workspaceId, projectId: id };
    }
    if (scope === 'board') {
      const board = await this.boards.findById(id);
      return board && { workspaceId: board.workspaceId, projectId: board.projectId };
    }
    const task = await this.tasks.findById(id);
    return (
      task && { workspaceId: task.workspaceId, projectId: task.projectId, boardId: task.boardId }
    );
  }
}
