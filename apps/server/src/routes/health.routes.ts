import { Router } from 'express';
import { getDatabaseState } from '../db/connection.js';

export const healthRouter = Router();

healthRouter.get('/', (_request, response) => {
  response.status(200).json({ status: 'ok' });
});

healthRouter.get('/live', (_request, response) => {
  response.status(200).json({ status: 'alive', uptime: process.uptime() });
});

healthRouter.get('/ready', (_request, response) => {
  const database = getDatabaseState();
  const ready = database === 'connected';
  response.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    checks: {
      database,
    },
  });
});
