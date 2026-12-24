import { Router } from 'express';
import { verifyToken } from '../../../middleware/auth.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import { listArchivedTasks, listBoardTasks } from '../../tasks/controllers/task.controller.js';
import { createColumn, listColumns } from '../controllers/board.controller.js';
import { boardParamsSchema, createColumnSchema } from '../validation/board.validation.js';

export const boardRouter = Router();

boardRouter.use(verifyToken);

boardRouter.post('/:boardId/columns', validate(createColumnSchema), createColumn);
boardRouter.get('/:boardId/columns', validate(boardParamsSchema), listColumns);
boardRouter.get('/:boardId/tasks', validate(boardParamsSchema), listBoardTasks);
boardRouter.get('/:boardId/tasks/archived', validate(boardParamsSchema), listArchivedTasks);
