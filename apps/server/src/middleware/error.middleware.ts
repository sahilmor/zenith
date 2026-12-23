import type { ErrorRequestHandler, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { captureError } from '../error-tracking.js';
import { AppError } from '../utils/app-error.js';
import { sendError } from '../utils/api-response.js';
import { logger } from '../utils/logger.js';

const { JsonWebTokenError, TokenExpiredError } = jwt;

export const notFoundHandler: RequestHandler = (request, response) => {
  sendError(response, 404, `Route ${request.method} ${request.originalUrl} not found`);
};

export const globalErrorHandler: ErrorRequestHandler = (error, request, response, next) => {
  void next;
  if (error instanceof ZodError) {
    sendError(response, 400, 'Validation failed', error.issues);
    return;
  }

  if (error instanceof TokenExpiredError) {
    sendError(response, 401, 'Token expired');
    return;
  }

  if (error instanceof JsonWebTokenError) {
    sendError(response, 401, 'Invalid token');
    return;
  }

  if (error instanceof mongoose.Error.ValidationError) {
    sendError(response, 400, 'Database validation failed', Object.values(error.errors));
    return;
  }

  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
    sendError(response, 409, 'Duplicate resource');
    return;
  }

  // The route's pattern rather than its address, which can hold an invite token.
  const where = {
    requestId: request.requestId,
    route: `${request.method} ${request.baseUrl}${(request.route as { path?: string } | undefined)?.path ?? ''}`,
  };

  if (error instanceof AppError) {
    // Such as an email that could not be sent: the person sees why, and so should we.
    if (error.statusCode >= 500) {
      logger.error('Request failed', { ...where, error: error.message });
      captureError(error, where);
    }
    sendError(response, error.statusCode, error.message, error.errors);
    return;
  }

  // Express turned the request away before a route ran: broken JSON, a body that is too big, or a
  // garbled address. The sender's mistake, not ours, and the message can quote what they sent.
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    sendError(response, status, 'The request could not be read');
    return;
  }

  captureError(error, where);
  logger.error('Unhandled application error', {
    ...where,
    error: error instanceof Error ? error.message : String(error),
    ...(env.NODE_ENV === 'production' || !(error instanceof Error) ? {} : { stack: error.stack }),
  });
  sendError(
    response,
    500,
    env.NODE_ENV === 'production'
      ? 'Internal server error'
      : error instanceof Error
        ? error.message
        : 'Internal server error',
  );
};
