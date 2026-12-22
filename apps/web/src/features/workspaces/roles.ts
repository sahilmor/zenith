import type { WorkspaceRole } from '@pm/types';

export const roleSummary: Record<WorkspaceRole, string> = {
  owner: 'Owners can do everything, including archiving the workspace.',
  admin: 'Admins also invite people, change roles and edit the workspace.',
  manager: 'Managers also create projects and change their columns.',
  member: 'Members can add, edit and move cards, and comment on them.',
  guest: 'Guests can open boards and cards, but not change them.',
};
