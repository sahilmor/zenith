import type { Types } from 'mongoose';
import { BoardModel } from '../../boards/models/board.model.js';
import { ColumnModel } from '../../boards/models/column.model.js';
import { NotificationModel } from '../../notifications/models/notification.model.js';
import { CommentModel } from '../../tasks/models/comment.model.js';
import { SubtaskModel } from '../../tasks/models/subtask.model.js';
import { TaskActivityModel } from '../../tasks/models/task-activity.model.js';
import { TaskModel } from '../../tasks/models/task.model.js';
import type { WorkspaceMemberDocument } from '../../workspaces/models/workspace-member.model.js';
import { seesEveryProject } from '../../../utils/workspace-access.js';
import { ProjectModel, type ProjectDocument } from '../models/project.model.js';

export class ProjectRepository {
  /** Reserves the next `count` card numbers and returns the first. Atomic, so two cards never share one. */
  public async reserveTaskNumbers(projectId: Types.ObjectId, count = 1): Promise<number | null> {
    const project = await ProjectModel.findByIdAndUpdate(
      projectId,
      { $inc: { taskCount: count } },
      { new: true },
    );
    return project ? project.taskCount - count + 1 : null;
  }

  public async create(input: {
    workspaceId: Types.ObjectId;
    name: string;
    key: string;
    description?: string | null;
    icon?: string | null;
    color?: string | null;
    coverImage?: string | null;
    visibility: 'private' | 'public';
    teamIds: Types.ObjectId[] | null;
    ownerId: Types.ObjectId;
    createdBy: Types.ObjectId;
  }): Promise<ProjectDocument> {
    return ProjectModel.create(input) as Promise<ProjectDocument>;
  }

  public async findById(projectId: Types.ObjectId): Promise<ProjectDocument | null> {
    return ProjectModel.findById(projectId).exec() as Promise<ProjectDocument | null>;
  }

  public async findByWorkspaceAndKey(
    workspaceId: Types.ObjectId,
    key: string,
  ): Promise<ProjectDocument | null> {
    return ProjectModel.findOne({ workspaceId, key }).exec() as Promise<ProjectDocument | null>;
  }

  public async listByWorkspace(workspaceId: Types.ObjectId): Promise<ProjectDocument[]> {
    return ProjectModel.find({ workspaceId }).sort({ status: 1, updatedAt: -1 }).exec() as Promise<
      ProjectDocument[]
    >;
  }

  /** Every project someone may see, from their memberships. The same rule as `canSeeProject`. */
  public async listVisibleIds(
    memberships: readonly WorkspaceMemberDocument[],
  ): Promise<Types.ObjectId[]> {
    if (memberships.length === 0) return [];
    return ProjectModel.distinct('_id', {
      $or: memberships.map((member) => ({
        workspaceId: member.workspaceId,
        ...(seesEveryProject(member)
          ? {}
          : { $or: [{ teamIds: null }, { teamIds: { $in: member.teamIds } }] }),
      })),
    }).exec() as Promise<Types.ObjectId[]>;
  }

  public async update(
    projectId: Types.ObjectId,
    update: Record<string, unknown>,
  ): Promise<ProjectDocument | null> {
    return ProjectModel.findByIdAndUpdate(projectId, update, {
      new: true,
    }).exec() as Promise<ProjectDocument | null>;
  }

  /** Contents go first, so a failed delete can simply be run again. */
  public async deleteWithContents(projectId: Types.ObjectId): Promise<void> {
    const [taskIds, boardIds] = (await Promise.all([
      TaskModel.distinct('_id', { projectId }),
      BoardModel.distinct('_id', { projectId }),
    ])) as [Types.ObjectId[], Types.ObjectId[]];
    await Promise.all([
      SubtaskModel.deleteMany({ taskId: { $in: taskIds } }),
      CommentModel.deleteMany({ taskId: { $in: taskIds } }),
      TaskActivityModel.deleteMany({ projectId }),
      NotificationModel.deleteMany({ projectId }),
      ColumnModel.deleteMany({ boardId: { $in: boardIds } }),
    ]);
    await TaskModel.deleteMany({ projectId });
    await BoardModel.deleteMany({ projectId });
    await ProjectModel.deleteOne({ _id: projectId });
  }
}
