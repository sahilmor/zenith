import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';
import { BadRequestError, UnauthorizedError } from '../../../utils/app-error.js';
import { sendSuccess } from '../../../utils/api-response.js';
import { asyncHandler } from '../../../utils/async-handler.js';
import { TaskCollaborationService } from '../services/task-collaboration.service.js';

const collaborationService = new TaskCollaborationService();

const requireUserId = (request: Request): Types.ObjectId => {
  if (!request.user) throw new UnauthorizedError('Authentication required');
  return request.user._id;
};

const paramObjectId = (value: string | undefined): Types.ObjectId => {
  if (!value) throw new BadRequestError('Missing route parameter');
  return new Types.ObjectId(value);
};

export const createComment: RequestHandler = asyncHandler(async (request, response) => {
  const comment = await collaborationService.createComment(
    paramObjectId(request.params.taskId),
    requireUserId(request),
    request.body,
  );
  sendSuccess(response, 201, 'Comment created', comment);
});

export const listComments: RequestHandler = asyncHandler(async (request, response) => {
  const comments = await collaborationService.listComments(
    paramObjectId(request.params.taskId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Comments retrieved', comments);
});

export const updateComment: RequestHandler = asyncHandler(async (request, response) => {
  const comment = await collaborationService.updateComment(
    paramObjectId(request.params.commentId),
    requireUserId(request),
    request.body,
  );
  sendSuccess(response, 200, 'Comment updated', comment);
});

export const deleteComment: RequestHandler = asyncHandler(async (request, response) => {
  await collaborationService.deleteComment(
    paramObjectId(request.params.commentId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Comment deleted');
});

export const createReply: RequestHandler = asyncHandler(async (request, response) => {
  const comment = await collaborationService.createReply(
    paramObjectId(request.params.commentId),
    requireUserId(request),
    request.body,
  );
  sendSuccess(response, 201, 'Reply created', comment);
});

export const listActivity: RequestHandler = asyncHandler(async (request, response) => {
  const activity = await collaborationService.listActivity(
    paramObjectId(request.params.taskId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Task activity retrieved', activity);
});
