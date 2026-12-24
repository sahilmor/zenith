import type { WorkspaceRole } from '@pm/types';
import type { Types } from 'mongoose';
import type { ProjectDocument } from '../features/projects/models/project.model.js';
import type { WorkspaceMemberDocument } from '../features/workspaces/models/workspace-member.model.js';
import type { WorkspaceRepository } from '../features/workspaces/repositories/workspace.repository.js';
import { ForbiddenError, NotFoundError } from './app-error.js';

type Member = Pick<WorkspaceMemberDocument, 'role' | 'teamIds'>;

/** Owners and admins see every project, so none can get lost. */
export const seesEveryProject = (member: Pick<Member, 'role'>): boolean =>
  member.role === 'owner' || member.role === 'admin';

/** A project is for its teams, or for the whole workspace when none were chosen. */
export const canSeeProject = (
  member: Member,
  project: { readonly teamIds?: readonly Types.ObjectId[] | null },
): boolean =>
  !project.teamIds ||
  seesEveryProject(member) ||
  project.teamIds.some((teamId) => member.teamIds.some((id) => id.equals(teamId)));

/**
 * Canonical workspace-membership check shared by every feature service.
 * Throws NotFoundError if the workspace is missing/archived, ForbiddenError
 * if the caller isn't an active member. Stricter than the
 * requireWorkspaceRole Express middleware (which doesn't check
 * archived/existence) because services are also called from contexts
 * without a request (sockets, jobs) that need the fuller check.
 */
export const requireWorkspaceMembership = async (
  workspaces: WorkspaceRepository,
  workspaceId: Types.ObjectId,
  userId: Types.ObjectId,
): Promise<WorkspaceMemberDocument> => {
  const [workspace, membership] = await Promise.all([
    workspaces.findWorkspaceById(workspaceId),
    workspaces.findMembership(workspaceId, userId),
  ]);
  if (!workspace || workspace.archived) throw new NotFoundError('Workspace not found');
  if (!membership || membership.status !== 'active')
    throw new ForbiddenError('Workspace access denied');
  return membership;
};

export const requireWorkspaceRole = async (
  workspaces: WorkspaceRepository,
  workspaceId: Types.ObjectId,
  userId: Types.ObjectId,
  roles: ReadonlySet<WorkspaceRole>,
  message = 'Workspace access denied',
): Promise<WorkspaceMemberDocument> => {
  const membership = await requireWorkspaceMembership(workspaces, workspaceId, userId);
  if (!roles.has(membership.role as WorkspaceRole)) throw new ForbiddenError(message);
  return membership;
};

interface ProjectAccessOptions {
  /** Leave out to let everyone in who may see the project. */
  readonly roles?: ReadonlySet<WorkspaceRole>;
  readonly message?: string;
  /** What someone hears who may not see it: the same as when the thing they asked for is gone. */
  readonly missing?: string;
}

/**
 * The one check in front of everything in a project: its board, cards, comments and live updates.
 * The project may still be loading, so that takes no extra trip to the database.
 */
export const requireProjectAccess = async (
  workspaces: WorkspaceRepository,
  workspaceId: Types.ObjectId,
  userId: Types.ObjectId,
  project: ProjectDocument | null | Promise<ProjectDocument | null>,
  {
    roles,
    message = 'Project access denied',
    missing = 'Project not found',
  }: ProjectAccessOptions = {},
): Promise<ProjectDocument> => {
  const [found, membership] = await Promise.all([
    project,
    requireWorkspaceMembership(workspaces, workspaceId, userId),
  ]);
  if (!found || !canSeeProject(membership, found)) throw new NotFoundError(missing);
  if (roles && !roles.has(membership.role as WorkspaceRole)) throw new ForbiddenError(message);
  return found;
};
