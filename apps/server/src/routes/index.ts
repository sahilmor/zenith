import { Router } from 'express';
import { authRouter } from '../features/auth/routes/auth.routes.js';
import { boardRouter } from '../features/boards/routes/board.routes.js';
import { notificationRouter } from '../features/notifications/routes/notification.routes.js';
import { columnRouter } from '../features/boards/routes/column.routes.js';
import { projectRouter } from '../features/projects/routes/project.routes.js';
import { columnTaskRouter } from '../features/tasks/routes/column-task.routes.js';
import { commentRouter } from '../features/tasks/routes/comment.routes.js';
import { subtaskRouter } from '../features/tasks/routes/subtask.routes.js';
import { taskRouter } from '../features/tasks/routes/task.routes.js';
import { workspaceRouter } from '../features/workspaces/routes/workspace.routes.js';
import { healthRouter } from './health.routes.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/workspaces', workspaceRouter);
apiRouter.use('/projects', projectRouter);
apiRouter.use('/boards', boardRouter);
apiRouter.use('/columns', columnRouter);
apiRouter.use('/columns', columnTaskRouter);
apiRouter.use('/tasks', taskRouter);
apiRouter.use('/subtasks', subtaskRouter);
apiRouter.use('/comments', commentRouter);
