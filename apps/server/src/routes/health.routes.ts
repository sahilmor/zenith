import { Router } from 'express';
import { getDatabaseState } from '../db/connection.js';

export const healthRouter = Router();

// The site opens these without CORS to tell a sleeping server from a lost connection. By default
// the browser would block that.
healthRouter.use((_request, response, next) => {
  response.set('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
});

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
