'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api/client';
import type { OpenCard } from '@/features/tasks/types';
import type {
  CreateWorkspaceInput,
  InvitationPreview,
  InviteMemberInput,
  Team,
  TeamInput,
  UpdateMemberRoleInput,
  UpdateWorkspaceInput,
  Workspace,
  WorkspaceInvitation,
  WorkspaceMember,
} from '../types';

export const workspaceKeys = {
  all: ['workspaces'] as const,
  detail: (workspaceId: string | null | undefined) => ['workspaces', workspaceId] as const,
  members: (workspaceId: string | null | undefined) =>
    ['workspaces', workspaceId, 'members'] as const,
  invitations: (workspaceId: string | null | undefined) =>
    ['workspaces', workspaceId, 'invitations'] as const,
  teams: (workspaceId: string | null | undefined) => ['workspaces', workspaceId, 'teams'] as const,
  /** Without a team: every list of open cards, My work too, to look at them again. */
  teamCards: (teamId?: string) => ['team-cards', ...(teamId ? [teamId] : [])] as const,
  myCards: (workspaceId: string | null | undefined) => ['team-cards', 'mine', workspaceId] as const,
  invitationPreview: (token: string | null | undefined) =>
    ['workspaces', 'invitations', token] as const,
};

export function useWorkspaces(enabled = true) {
  return useQuery({
    queryKey: workspaceKeys.all,
    queryFn: () => apiRequest<Workspace[]>('/api/workspaces'),
    enabled,
  });
}

export function useWorkspace(workspaceId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: workspaceKeys.detail(workspaceId),
    queryFn: () => apiRequest<Workspace>(`/api/workspaces/${workspaceId}`),
    enabled: enabled && Boolean(workspaceId),
  });
}

export function useWorkspaceRole(workspaceId: string | null | undefined) {
  return useWorkspaces().data?.find((workspace) => workspace.id === workspaceId)?.currentUserRole;
}

export function useCreateWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-create'],
    meta: {
      loadingTitle: 'Creating workspace',
      successTitle: 'Workspace created',
      errorTitle: 'Workspace creation failed',
    },
    mutationFn: (input: CreateWorkspaceInput) =>
      apiRequest<Workspace>('/api/workspaces', { method: 'POST', body: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }),
  });
}

export function useUpdateWorkspace(workspaceId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-update'],
    meta: {
      loadingTitle: 'Updating workspace',
      successTitle: 'Workspace updated',
      errorTitle: 'Workspace update failed',
    },
    mutationFn: (input: UpdateWorkspaceInput) =>
      apiRequest<Workspace>(`/api/workspaces/${workspaceId}`, { method: 'PATCH', body: input }),
    onSuccess: (workspace) => {
      queryClient.setQueryData(workspaceKeys.detail(workspace.id), workspace);
      queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
    },
  });
}

export function useDeleteWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-archive'],
    meta: {
      loadingTitle: 'Archiving workspace',
      successTitle: 'Workspace archived',
      errorTitle: 'Workspace archive failed',
    },
    mutationFn: (workspaceId: string) =>
      apiRequest<unknown>(`/api/workspaces/${workspaceId}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }),
  });
}

export function useMembers(workspaceId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: workspaceKeys.members(workspaceId),
    queryFn: () => apiRequest<WorkspaceMember[]>(`/api/workspaces/${workspaceId}/members`),
    enabled: enabled && Boolean(workspaceId),
  });
}

export function useInviteMember(workspaceId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-invite-member'],
    meta: {
      loadingTitle: 'Sending invitation',
      successTitle: 'Invitation sent',
      errorTitle: 'Invitation failed',
    },
    mutationFn: (input: InviteMemberInput) =>
      apiRequest<WorkspaceInvitation>(`/api/workspaces/${workspaceId}/invitations`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: workspaceKeys.members(workspaceId) });
      queryClient.invalidateQueries({ queryKey: workspaceKeys.invitations(workspaceId) });
    },
  });
}

export function useInvitationPreview(token: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: workspaceKeys.invitationPreview(token),
    queryFn: () => apiRequest<InvitationPreview>(`/api/workspaces/invitations/${token}`),
    enabled: enabled && Boolean(token),
    retry: false,
  });
}

export function useUpdateMemberRole(workspaceId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-update-member-role'],
    meta: {
      loadingTitle: 'Updating role',
      successTitle: 'Role updated',
      errorTitle: 'Role update failed',
    },
    mutationFn: ({ memberId, input }: { memberId: string; input: UpdateMemberRoleInput }) =>
      apiRequest<WorkspaceMember>(`/api/workspaces/${workspaceId}/members/${memberId}`, {
        method: 'PATCH',
        body: input,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: workspaceKeys.members(workspaceId) }),
  });
}

export function useRemoveMember(workspaceId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-remove-member'],
    meta: {
      loadingTitle: 'Removing member',
      successTitle: 'Member removed',
      errorTitle: 'Remove failed',
    },
    mutationFn: (memberId: string) =>
      apiRequest<unknown>(`/api/workspaces/${workspaceId}/members/${memberId}`, {
        method: 'DELETE',
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: workspaceKeys.members(workspaceId) }),
  });
}

export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-accept-invitation'],
    meta: {
      loadingTitle: 'Accepting invitation',
      successTitle: 'Invitation accepted',
      errorTitle: 'Invitation failed',
    },
    mutationFn: (token: string) =>
      apiRequest<Workspace>('/api/workspaces/invitations/accept', {
        method: 'POST',
        body: { token },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }),
  });
}

export function useInvitations(workspaceId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: workspaceKeys.invitations(workspaceId),
    queryFn: () => apiRequest<WorkspaceInvitation[]>(`/api/workspaces/${workspaceId}/invitations`),
    enabled: enabled && Boolean(workspaceId),
  });
}

export function useTeams(workspaceId: string | null | undefined) {
  return useQuery({
    queryKey: workspaceKeys.teams(workspaceId),
    queryFn: () => apiRequest<Team[]>(`/api/workspaces/${workspaceId}/teams`),
    enabled: Boolean(workspaceId),
  });
}

export function useTeamCards(workspaceId: string | null | undefined, teamId: string) {
  return useQuery({
    queryKey: workspaceKeys.teamCards(teamId),
    queryFn: () => apiRequest<OpenCard[]>(`/api/workspaces/${workspaceId}/teams/${teamId}/cards`),
    enabled: Boolean(workspaceId),
    // Cards change on the boards, so look again on every visit.
    staleTime: 0,
  });
}

/** What the person signed in still has to do, from every project in the workspace. */
export function useMyCards(workspaceId: string | null | undefined) {
  return useQuery({
    queryKey: workspaceKeys.myCards(workspaceId),
    queryFn: () => apiRequest<OpenCard[]>(`/api/workspaces/${workspaceId}/my-cards`),
    enabled: Boolean(workspaceId),
    staleTime: 0,
  });
}

/** Makes a team, or changes the one with `teamId`. */
export function useSaveTeam(workspaceId: string | null | undefined, teamId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['team-save'],
    meta: {
      loadingTitle: 'Saving team',
      successTitle: teamId ? 'Team updated' : 'Team created',
      errorTitle: "Couldn't save the team",
    },
    mutationFn: (input: TeamInput) =>
      apiRequest<Team>(`/api/workspaces/${workspaceId}/teams${teamId ? `/${teamId}` : ''}`, {
        method: teamId ? 'PATCH' : 'POST',
        body: input,
      }),
    // Everything under the workspace: its teams, but also who is in them and who sees what.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.detail(workspaceId) }),
  });
}

export function useDeleteTeam(workspaceId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['team-delete'],
    meta: {
      loadingTitle: 'Deleting team',
      successTitle: 'Team deleted',
      errorTitle: "Couldn't delete the team",
    },
    mutationFn: (teamId: string) =>
      apiRequest<unknown>(`/api/workspaces/${workspaceId}/teams/${teamId}`, { method: 'DELETE' }),
    // Everything: the projects that were for this team have changed too.
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export function useLeaveWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ['workspace-leave'],
    meta: {
      loadingTitle: 'Leaving workspace',
      successTitle: 'You left the workspace',
      errorTitle: "Couldn't leave the workspace",
    },
    mutationFn: (workspaceId: string) =>
      apiRequest<unknown>(`/api/workspaces/${workspaceId}/leave`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }),
  });
}
