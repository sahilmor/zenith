import type { RequestHandler } from 'express';
import { sendSuccess } from '../../../utils/api-response.js';
import { asyncHandler } from '../../../utils/async-handler.js';
import { TeamService } from '../services/team.service.js';
import { paramObjectId, requireUserId } from './workspace.controller.js';

const teamService = new TeamService();

export const listTeams: RequestHandler = asyncHandler(async (request, response) => {
  const teams = await teamService.listTeams(
    paramObjectId(request.params.workspaceId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Teams retrieved', teams);
});

export const listTeamCards: RequestHandler = asyncHandler(async (request, response) => {
  const cards = await teamService.listCards(
    paramObjectId(request.params.workspaceId),
    paramObjectId(request.params.teamId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Team cards retrieved', cards);
});

export const createTeam: RequestHandler = asyncHandler(async (request, response) => {
  const team = await teamService.createTeam(
    paramObjectId(request.params.workspaceId),
    requireUserId(request),
    request.body,
  );
  sendSuccess(response, 201, 'Team created', team);
});

export const updateTeam: RequestHandler = asyncHandler(async (request, response) => {
  const team = await teamService.updateTeam(
    paramObjectId(request.params.workspaceId),
    paramObjectId(request.params.teamId),
    requireUserId(request),
    request.body,
  );
  sendSuccess(response, 200, 'Team updated', team);
});

export const deleteTeam: RequestHandler = asyncHandler(async (request, response) => {
  await teamService.deleteTeam(
    paramObjectId(request.params.workspaceId),
    paramObjectId(request.params.teamId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Team deleted');
});
