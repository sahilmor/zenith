import type { ProjectSummary, WorkspaceRole } from '@pm/types';
import type { Types } from 'mongoose';
import { WorkspaceRepository } from '../../workspaces/repositories/workspace.repository.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../../utils/app-error.js';
import {
  canSeeProject,
  requireProjectAccess,
  requireWorkspaceMembership,
  requireWorkspaceRole,
} from '../../../utils/workspace-access.js';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { WorkspaceMemberModel } from '../../workspaces/models/workspace-member.model.js';
import type { WorkspaceMemberDocument } from '../../workspaces/models/workspace-member.model.js';
import { requireTeams } from '../../workspaces/services/team.service.js';
import { BoardService } from '../../boards/services/board.service.js';
import { notificationService } from '../../notifications/services/notification.service.js';
import type { ProjectDocument } from '../models/project.model.js';
import { toProjectSummary } from '../project-summary.js';
import { ProjectRepository } from '../repositories/project.repository.js';
import type { CreateProjectInput, UpdateProjectInput } from '../validation/project.validation.js';

const projectWriteRoles = new Set<WorkspaceRole>(['owner', 'admin', 'manager']);

export class ProjectService {
  public constructor(
    private readonly projects = new ProjectRepository(),
    private readonly workspaces = new WorkspaceRepository(),
    private readonly boards = new BoardService(),
  ) {}

  public async createProject(
    workspaceId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CreateProjectInput,
  ): Promise<ProjectSummary> {
    const membership = await requireWorkspaceRole(
      this.workspaces,
      workspaceId,
      userId,
      projectWriteRoles,
      'Project manager access required',
    );
    const teamIds = await this.requireOwnTeams(membership, input.teamIds ?? null);
    const existing = await this.projects.findByWorkspaceAndKey(workspaceId, input.key);
    if (existing) throw new ConflictError('Project key already exists in this workspace');
    const project = await this.projects.create({
      workspaceId,
      name: input.name,
      key: input.key,
      description: input.description ?? null,
      icon: input.icon ?? null,
      color: input.color ?? null,
      coverImage: input.coverImage ?? null,
      visibility: input.visibility,
      teamIds,
      ownerId: userId,
      createdBy: userId,
    });
    await this.boards.createBoard(project);
    const summary = toProjectSummary(project);
    await realtimeService.syncAccess(summary.workspaceId, userId.toString());
    realtimeService.emitMutation({
      resource: 'project',
      action: 'created',
      workspaceId: summary.workspaceId,
      projectId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    const members = await WorkspaceMemberModel.find({
      workspaceId,
      status: 'active',
      userId: { $ne: userId },
    }).exec();
    await Promise.all(
      members.map((member) =>
        notificationService.create({
          userId: member.userId,
          workspaceId,
          projectId: project._id,
          actorId: userId,
          type: 'project_created',
          projectName: project.name,
        }),
      ),
    );
    return summary;
  }

  public async listProjects(
    workspaceId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<ProjectSummary[]> {
    const [projects, membership] = await Promise.all([
      this.projects.listByWorkspace(workspaceId),
      requireWorkspaceMembership(this.workspaces, workspaceId, userId),
    ]);
    return projects.filter((project) => canSeeProject(membership, project)).map(toProjectSummary);
  }

  public async getProject(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<ProjectSummary> {
    const project = await this.requireProjectAccess(projectId, userId);
    return toProjectSummary(project);
  }

  public async updateProject(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
    input: UpdateProjectInput,
  ): Promise<ProjectSummary> {
    const project = await this.requireProjectWriteAccess(projectId, userId);
    this.ensureActive(project);
    const update: Record<string, unknown> = { ...input };
    if (input.teamIds !== undefined) {
      const membership = await requireWorkspaceMembership(
        this.workspaces,
        project.workspaceId,
        userId,
      );
      update.teamIds = await this.requireOwnTeams(membership, input.teamIds);
    }
    const updated = await this.projects.update(projectId, update);
    if (!updated) throw new NotFoundError('Project not found');
    const summary = toProjectSummary(updated);
    // Before the news goes out, so whoever just lost the project doesn't hear it.
    if (input.teamIds !== undefined)
      await realtimeService.syncAccess(summary.workspaceId, userId.toString());
    realtimeService.emitMutation({
      resource: 'project',
      action: 'updated',
      workspaceId: summary.workspaceId,
      projectId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async archiveProject(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<ProjectSummary> {
    const project = await this.requireProjectWriteAccess(projectId, userId);
    this.ensureActive(project);
    const updated = await this.projects.update(projectId, {
      status: 'archived',
      archivedAt: new Date(),
    });
    if (!updated) throw new NotFoundError('Project not found');
    const summary = toProjectSummary(updated);
    realtimeService.emitMutation({
      resource: 'project',
      action: 'archived',
      workspaceId: summary.workspaceId,
      projectId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async restoreProject(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<ProjectSummary> {
    const project = await this.requireProjectWriteAccess(projectId, userId);
    if (project.status !== 'archived') return toProjectSummary(project);
    const updated = await this.projects.update(projectId, {
      status: 'active',
      archivedAt: null,
    });
    if (!updated) throw new NotFoundError('Project not found');
    const summary = toProjectSummary(updated);
    realtimeService.emitMutation({
      resource: 'project',
      action: 'restored',
      workspaceId: summary.workspaceId,
      projectId: summary.id,
      actorId: userId.toString(),
      data: summary,
    });
    return summary;
  }

  public async deleteProject(projectId: Types.ObjectId, userId: Types.ObjectId): Promise<void> {
    const project = await this.requireProjectWriteAccess(projectId, userId);
    await this.projects.deleteWithContents(projectId);
    realtimeService.emitMutation({
      resource: 'project',
      action: 'deleted',
      workspaceId: project.workspaceId.toString(),
      projectId: project.id,
      actorId: userId.toString(),
      data: { projectId: project.id },
    });
    await realtimeService.syncAccess(project.workspaceId.toString(), userId.toString());
  }

  private async requireProjectAccess(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
    roles?: ReadonlySet<WorkspaceRole>,
  ): Promise<ProjectDocument> {
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundError('Project not found');
    return requireProjectAccess(this.workspaces, project.workspaceId, userId, project, {
      ...(roles ? { roles } : {}),
      message: 'Project manager access required',
    });
  }

  private requireProjectWriteAccess(
    projectId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<ProjectDocument> {
    return this.requireProjectAccess(projectId, userId, projectWriteRoles);
  }

  /** The teams a project is for. A manager can't pick teams that would hide it from themselves. */
  private async requireOwnTeams(
    membership: WorkspaceMemberDocument,
    input: readonly string[] | null,
  ): Promise<Types.ObjectId[] | null> {
    if (!input) return null;
    const teamIds = await requireTeams(membership.workspaceId, input);
    if (!canSeeProject(membership, { teamIds }))
      throw new BadRequestError('Pick at least one team you are in, or you lose this project');
    return teamIds;
  }

  private ensureActive(project: ProjectDocument): void {
    if (project.status === 'archived')
      throw new ForbiddenError('Archived projects cannot be modified');
  }
}
