import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

/** The browser tab that sent the request being handled, for the live updates that come of it. */
export const requestTab = new AsyncLocalStorage<string | undefined>();

export const requestContext: RequestHandler = (request, response, next) => {
  const forwardedRequestId = request.header('x-request-id');
  const requestId = forwardedRequestId?.trim() || crypto.randomUUID();
  request.requestId = requestId;
  response.setHeader('x-request-id', requestId);
  // It is passed on to other people, so it is kept short.
  requestTab.run(request.header('x-tab-id')?.slice(0, 64), next);
};
