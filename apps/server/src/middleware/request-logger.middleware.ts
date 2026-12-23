import type { RequestHandler } from 'express';
import { logger } from '../utils/logger.js';
import { clientIp } from './security.middleware.js';

export const requestLogger: RequestHandler = (request, response, next) => {
  const startedAt = process.hrtime.bigint();
  response.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    logger.info('HTTP request completed', {
      requestId: request.requestId,
      method: request.method,
      path: request.originalUrl,
      statusCode: response.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ip: clientIp(request),
      userId: request.user?.id,
    });
  });
  next();
};
