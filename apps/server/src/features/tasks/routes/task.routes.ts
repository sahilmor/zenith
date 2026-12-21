import { Router } from 'express';
import { verifyToken } from '../../../middleware/auth.middleware.js';
import { validate } from '../../../middleware/validate.middleware.js';
import {
  createComment,
  listActivity,
  listComments,
} from '../controllers/task-collaboration.controller.js';
import {
  archiveTask,
  createSubtask,
  deleteTask,
  getTask,
  listSubtasks,
  reorderTasks,
  restoreTask,
  updateTask,
} from '../controllers/task.controller.js';
import { createCommentSchema } from '../validation/task-collaboration.validation.js';
import {
  archiveTaskSchema,
  createSubtaskSchema,
  reorderTasksSchema,
  restoreTaskSchema,
  taskParamsSchema,
  updateTaskSchema,
} from '../validation/task.validation.js';

export const taskRouter = Router();

taskRouter.use(verifyToken);

taskRouter.post('/reorder', validate(reorderTasksSchema), reorderTasks);
taskRouter.get('/:taskId', validate(taskParamsSchema), getTask);
taskRouter.patch('/:taskId', validate(updateTaskSchema), updateTask);
taskRouter.delete('/:taskId', validate(taskParamsSchema), deleteTask);
taskRouter.post('/:taskId/archive', validate(archiveTaskSchema), archiveTask);
taskRouter.post('/:taskId/restore', validate(restoreTaskSchema), restoreTask);
taskRouter.post('/:taskId/subtasks', validate(createSubtaskSchema), createSubtask);
taskRouter.get('/:taskId/subtasks', validate(taskParamsSchema), listSubtasks);
taskRouter.post('/:taskId/comments', validate(createCommentSchema), createComment);
taskRouter.get('/:taskId/comments', validate(taskParamsSchema), listComments);
taskRouter.get('/:taskId/activity', validate(taskParamsSchema), listActivity);
