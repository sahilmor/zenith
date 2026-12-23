import type { RequestHandler } from 'express';
import { logger } from '../utils/logger.js';
import { clientIp } from './security.middleware.js';

// An invite token works like a password for a week, so it stays out of the logs.
const loggedPath = (url: string): string =>
  url.replace(/\/invitations\/[a-f\d]{24,}/i, '/invitations/[token]');

// Search the logs for 'Slow HTTP request' to see what needs work.
const slowRequestMs = 2000;

export const requestLogger: RequestHandler = (request, response, next) => {
  const startedAt = process.hrtime.bigint();
  response.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const slow = durationMs > slowRequestMs;
    logger[slow ? 'warn' : 'info'](slow ? 'Slow HTTP request' : 'HTTP request completed', {
      requestId: request.requestId,
      method: request.method,
      path: loggedPath(request.originalUrl),
      statusCode: response.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ip: clientIp(request),
      userId: request.user?.id,
    });
  });
  next();
};
