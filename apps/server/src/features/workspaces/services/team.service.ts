import type { TeamCard, TeamSummary, WorkspaceRole } from '@pm/types';
import { Types } from 'mongoose';
import { realtimeService } from '../../../sockets/realtime.service.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../../utils/app-error.js';
import {
  canSeeProject,
  requireWorkspaceMembership,
  requireWorkspaceRole,
} from '../../../utils/workspace-access.js';
import { ColumnModel, type Column } from '../../boards/models/column.model.js';
import { ProjectModel } from '../../projects/models/project.model.js';
import { TaskModel, type Task } from '../../tasks/models/task.model.js';
import { TeamModel, teamNameCollation, type TeamDocument } from '../models/team.model.js';
import { WorkspaceInvitationModel } from '../models/workspace-invitation.model.js';
import { WorkspaceMemberModel } from '../models/workspace-member.model.js';
import { WorkspaceRepository } from '../repositories/workspace.repository.js';
import type { CreateTeamInput, UpdateTeamInput } from '../validation/workspace.validation.js';

const teamManagerRoles = new Set<WorkspaceRole>(['owner', 'admin']);

// ponytail: goes by the column's name, as the board does (kanban-board.tsx).
const doneColumn = /^(done|completed?)$/i;

/** The teams with these ids, which all have to be in this workspace. */
export const requireTeams = async (
  workspaceId: Types.ObjectId,
  teamIds: readonly string[],
): Promise<Types.ObjectId[]> => {
  const ids = [...new Set(teamIds)].map((id) => new Types.ObjectId(id));
  const found = ids.length
    ? await TeamModel.countDocuments({ _id: { $in: ids }, workspaceId }).exec()
    : 0;
  if (found !== ids.length) throw new BadRequestError('Team not found in this workspace');
  return ids;
};

export class TeamService {
  public constructor(private readonly workspaces = new WorkspaceRepository()) {}

  public async listTeams(
    workspaceId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TeamSummary[]> {
    const [teams] = await Promise.all([
      TeamModel.find({ workspaceId }).collation(teamNameCollation).sort({ name: 1 }).exec(),
      requireWorkspaceMembership(this.workspaces, workspaceId, userId),
    ]);
    return teams.map((team) => this.toSummary(team));
  }

  /** What is still to do in the team's projects, as far as this person may see those. */
  public async listCards(
    workspaceId: Types.ObjectId,
    teamId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<TeamCard[]> {
    const [membership, team, projects] = await Promise.all([
      requireWorkspaceMembership(this.workspaces, workspaceId, userId),
      TeamModel.exists({ _id: teamId, workspaceId }),
      ProjectModel.find({ workspaceId, teamIds: teamId, status: 'active' }).exec(),
    ]);
    if (!team) throw new NotFoundError('Team not found');
    const visible = projects.filter((project) => canSeeProject(membership, project));
    if (visible.length === 0) return [];
    // The column comes along with the card, so this is one trip to the database.
    const cards = await TaskModel.aggregate<Task & { _id: Types.ObjectId; column: Column }>([
      { $match: { projectId: { $in: visible.map((project) => project._id) }, archived: false } },
      {
        $lookup: {
          from: ColumnModel.collection.name,
          localField: 'columnId',
          foreignField: '_id',
          as: 'column',
        },
      },
      { $unwind: '$column' },
      { $match: { 'column.archived': false, 'column.name': { $not: doneColumn } } },
      { $project: { description: 0 } },
    ]);
    return cards.map((card) => ({
      id: card._id.toString(),
      projectId: card.projectId.toString(),
      number: card.number ?? null,
      title: card.title,
      priority: card.priority,
      status: card.status,
      assigneeIds: card.assigneeIds.map(String),
      dueDate: card.dueDate?.toISOString() ?? null,
      columnName: card.column.name,
    }));
  }

  public async createTeam(
    workspaceId: Types.ObjectId,
    userId: Types.ObjectId,
    input: CreateTeamInput,
  ): Promise<TeamSummary> {
    await this.requireManager(workspaceId, userId);
    await this.ensureNameFree(workspaceId, input.name);
    const team = await TeamModel.create({ workspaceId, name: input.name, createdBy: userId });
    await this.setMembers(team, input.memberIds);
    return this.announce(team, userId, 'created');
  }

  public async updateTeam(
    workspaceId: Types.ObjectId,
    teamId: Types.ObjectId,
    userId: Types.ObjectId,
    input: UpdateTeamInput,
  ): Promise<TeamSummary> {
    await this.requireManager(workspaceId, userId);
    const team = await this.requireTeam(workspaceId, teamId);
    if (input.name !== undefined) {
      await this.ensureNameFree(workspaceId, input.name, teamId);
      team.name = input.name;
      await team.save();
    }
    if (input.memberIds) await this.setMembers(team, input.memberIds);
    return this.announce(team, userId, 'updated');
  }

  /**
   * A project that was only for this team is then for owners and admins only. It never opens up to
   * everyone by accident. The team itself goes last, so a failed delete can simply be run again.
   */
  public async deleteTeam(
    workspaceId: Types.ObjectId,
    teamId: Types.ObjectId,
    userId: Types.ObjectId,
  ): Promise<void> {
    await this.requireManager(workspaceId, userId);
    const team = await this.requireTeam(workspaceId, teamId);
    const mine = { workspaceId, teamIds: teamId };
    const without = { $pull: { teamIds: teamId } };
    await Promise.all([
      WorkspaceMemberModel.updateMany(mine, without).exec(),
      WorkspaceInvitationModel.updateMany(mine, without).exec(),
      ProjectModel.updateMany(mine, without).exec(),
    ]);
    await TeamModel.deleteOne({ _id: teamId }).exec();
    await this.announce(team, userId, 'deleted');
  }

  /** Someone who left the workspace while the list was open is simply left out. */
  private async setMembers(team: TeamDocument, memberIds: readonly string[]): Promise<void> {
    const { workspaceId, _id: teamId } = team;
    const userIds = memberIds.map((id) => new Types.ObjectId(id));
    await Promise.all([
      WorkspaceMemberModel.updateMany(
        { workspaceId, userId: { $in: userIds } },
        { $addToSet: { teamIds: teamId } },
      ).exec(),
      WorkspaceMemberModel.updateMany(
        { workspaceId, userId: { $nin: userIds }, teamIds: teamId },
        { $pull: { teamIds: teamId } },
      ).exec(),
    ]);
  }

  private async announce(
    team: TeamDocument,
    userId: Types.ObjectId,
    action: 'created' | 'updated' | 'deleted',
  ): Promise<TeamSummary> {
    const workspaceId = team.workspaceId.toString();
    realtimeService.emitMutation({
      resource: 'team',
      action,
      workspaceId,
      actorId: userId.toString(),
    });
    await realtimeService.syncAccess(workspaceId, userId.toString());
    return this.toSummary(team);
  }

  private requireManager(workspaceId: Types.ObjectId, userId: Types.ObjectId): Promise<unknown> {
    return requireWorkspaceRole(
      this.workspaces,
      workspaceId,
      userId,
      teamManagerRoles,
      'Workspace manager access required',
    );
  }

  private async requireTeam(
    workspaceId: Types.ObjectId,
    teamId: Types.ObjectId,
  ): Promise<TeamDocument> {
    const team = await TeamModel.findOne({ _id: teamId, workspaceId }).exec();
    if (!team) throw new NotFoundError('Team not found');
    return team;
  }

  private async ensureNameFree(
    workspaceId: Types.ObjectId,
    name: string,
    except?: Types.ObjectId,
  ): Promise<void> {
    const taken = await TeamModel.exists({
      workspaceId,
      name,
      ...(except ? { _id: { $ne: except } } : {}),
    }).collation(teamNameCollation);
    if (taken) throw new ConflictError('There is already a team with this name');
  }

  private toSummary(team: TeamDocument): TeamSummary {
    return {
      id: team.id,
      workspaceId: team.workspaceId.toString(),
      name: team.name,
      createdAt: team.createdAt.toISOString(),
      updatedAt: team.updatedAt.toISOString(),
    };
  }
}
