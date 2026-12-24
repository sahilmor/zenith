import { Router } from 'express';
import { verifyToken } from '../../../middleware/auth.middleware.js';
import { rateLimit } from '../../../middleware/security.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { requireWorkspaceRole } from '../../../middleware/workspace-auth.middleware.js';
import {
  acceptInvitation,
  archiveWorkspace,
  createWorkspace,
  getWorkspace,
  inviteMember,
  leaveWorkspace,
  listInvitations,
  listMembers,
  listWorkspaces,
  previewInvitation,
  removeMember,
  updateMemberRole,
  updateWorkspace,
} from '../controllers/workspace.controller.js';
import {
  createTeam,
  deleteTeam,
  listTeamCards,
  listTeams,
  updateTeam,
} from '../controllers/team.controller.js';
import {
  acceptInvitationSchema,
  createTeamSchema,
  createWorkspaceSchema,
  inviteMemberSchema,
  invitationTokenParamsSchema,
  memberParamsSchema,
  teamParamsSchema,
  updateMemberRoleSchema,
  updateTeamSchema,
  updateWorkspaceSchema,
  workspaceParamsSchema,
} from '../validation/workspace.validation.js';
import { createProject, listProjects } from '../../projects/controllers/project.controller.js';
import { listMyCards } from '../../tasks/controllers/task.controller.js';
import {
  createProjectSchema,
  workspaceProjectParamsSchema,
} from '../../projects/validation/project.validation.js';

export const workspaceRouter = Router();
// Every invite sends an email, so one account can't use Zenith to send spam or use up the quota.
const inviteLimit = rateLimit(30, 24 * 60 * 60 * 1000, (request) => request.user?.id ?? '');

workspaceRouter.use(verifyToken);

workspaceRouter.post('/', validate(createWorkspaceSchema), createWorkspace);
workspaceRouter.get('/', listWorkspaces);
workspaceRouter.post('/invitations/accept', validate(acceptInvitationSchema), acceptInvitation);
workspaceRouter.get(
  '/invitations/:token',
  validate(invitationTokenParamsSchema),
  previewInvitation,
);

workspaceRouter.post('/:workspaceId/projects', validate(createProjectSchema), createProject);
workspaceRouter.get('/:workspaceId/projects', validate(workspaceProjectParamsSchema), listProjects);

workspaceRouter.get('/:workspaceId', validate(workspaceParamsSchema), getWorkspace);
workspaceRouter.patch(
  '/:workspaceId',
  validate(updateWorkspaceSchema),
  requireWorkspaceRole(['owner', 'admin']),
  updateWorkspace,
);
workspaceRouter.delete(
  '/:workspaceId',
  validate(workspaceParamsSchema),
  requireWorkspaceRole(['owner', 'admin']),
  archiveWorkspace,
);
workspaceRouter.post(
  '/:workspaceId/invitations',
  validate(inviteMemberSchema),
  requireWorkspaceRole(['owner', 'admin']),
  inviteLimit,
  inviteMember,
);
workspaceRouter.get(
  '/:workspaceId/invitations',
  validate(workspaceParamsSchema),
  requireWorkspaceRole(['owner', 'admin']),
  listInvitations,
);
workspaceRouter.get('/:workspaceId/members', validate(workspaceParamsSchema), listMembers);
workspaceRouter.patch(
  '/:workspaceId/members/:memberId',
  validate(updateMemberRoleSchema),
  requireWorkspaceRole(['owner', 'admin']),
  updateMemberRole,
);
workspaceRouter.delete(
  '/:workspaceId/members/:memberId',
  validate(memberParamsSchema),
  requireWorkspaceRole(['owner', 'admin']),
  removeMember,
);
workspaceRouter.get('/:workspaceId/my-cards', validate(workspaceParamsSchema), listMyCards);
workspaceRouter.get('/:workspaceId/teams', validate(workspaceParamsSchema), listTeams);
workspaceRouter.post('/:workspaceId/teams', validate(createTeamSchema), createTeam);
workspaceRouter.patch('/:workspaceId/teams/:teamId', validate(updateTeamSchema), updateTeam);
workspaceRouter.get('/:workspaceId/teams/:teamId/cards', validate(teamParamsSchema), listTeamCards);
workspaceRouter.delete('/:workspaceId/teams/:teamId', validate(teamParamsSchema), deleteTeam);
workspaceRouter.post('/:workspaceId/leave', validate(workspaceParamsSchema), leaveWorkspace);
