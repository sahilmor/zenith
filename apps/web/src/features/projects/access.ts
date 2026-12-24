import type { WorkspaceMember } from '@/features/workspaces/types';
import type { Project } from './types';

/** The same rule as on the server (utils/workspace-access.ts), which has the last word. */
export const canSeeProject = (
  member: Pick<WorkspaceMember, 'role' | 'teamIds'>,
  project: Pick<Project, 'teamIds'>,
): boolean =>
  !project.teamIds ||
  member.role === 'owner' ||
  member.role === 'admin' ||
  project.teamIds.some((teamId) => member.teamIds.includes(teamId));
