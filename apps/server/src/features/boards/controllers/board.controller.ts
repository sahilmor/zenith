import type { Request, RequestHandler } from 'express';
import { Types } from 'mongoose';
import { BadRequestError, UnauthorizedError } from '../../../utils/app-error.js';
import { sendSuccess } from '../../../utils/api-response.js';
import { asyncHandler } from '../../../utils/async-handler.js';
import { BoardService } from '../services/board.service.js';

const boardService = new BoardService();

const requireUserId = (request: Request): Types.ObjectId => {
  if (!request.user) throw new UnauthorizedError('Authentication required');
  return request.user._id;
};

const paramObjectId = (value: string | undefined): Types.ObjectId => {
  if (!value) throw new BadRequestError('Missing route parameter');
  return new Types.ObjectId(value);
};

export const getProjectBoard: RequestHandler = asyncHandler(async (request, response) => {
  const board = await boardService.getProjectBoard(
    paramObjectId(request.params.projectId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Board retrieved', board);
});

export const createColumn: RequestHandler = asyncHandler(async (request, response) => {
  const column = await boardService.createColumn(
    paramObjectId(request.params.boardId),
    requireUserId(request),
    request.body,
  );
  sendSuccess(response, 201, 'Column created', column);
});

export const listColumns: RequestHandler = asyncHandler(async (request, response) => {
  const columns = await boardService.listColumns(
    paramObjectId(request.params.boardId),
    requireUserId(request),
  );
  sendSuccess(response, 200, 'Columns retrieved', columns);
});

export const updateColumn: RequestHandler = asyncHandler(async (request, response) => {
  const column = await boardService.updateColumn(
    paramObjectId(request.params.columnId),
    requireUserId(request),
    request.body,
  );
  sendSuccess(response, 200, 'Column updated', column);
});

export const deleteColumn: RequestHandler = asyncHandler(async (request, response) => {
  await boardService.deleteColumn(paramObjectId(request.params.columnId), requireUserId(request));
  sendSuccess(response, 200, 'Column deleted');
});
