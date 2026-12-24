import type {
  TeamCard,
  TeamSummary,
  WorkspaceInvitationSummary,
  WorkspaceInvitationPreview,
  WorkspaceMemberSummary,
  WorkspaceRole,
  WorkspaceSummary,
  WorkspaceVisibility,
} from '@pm/types';

export type Workspace = WorkspaceSummary;
export type WorkspaceMember = WorkspaceMemberSummary;
export type WorkspaceInvitation = WorkspaceInvitationSummary;
export type Team = TeamSummary;
export type { TeamCard };
export type InvitationPreview = WorkspaceInvitationPreview;

export interface CreateWorkspaceInput {
  name: string;
  description?: string | null;
  visibility?: WorkspaceVisibility;
}

export interface UpdateWorkspaceInput {
  name?: string;
  description?: string | null;
  logo?: string | null;
  visibility?: WorkspaceVisibility;
  settings?: {
    allowPublicDiscovery?: boolean;
  };
}

export interface InviteMemberInput {
  email: string;
  role: Exclude<WorkspaceRole, 'owner'>;
  teamIds?: string[];
}

export interface TeamInput {
  name: string;
  /** User ids: everyone in the team, not only who is new. */
  memberIds: string[];
}

export interface UpdateMemberRoleInput {
  role: WorkspaceRole;
}
