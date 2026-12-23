import * as Sentry from '@sentry/node';
import { env } from './config/env.js';

/** Sends crashes and 5xx errors to Sentry, which emails about new ones. Off without SENTRY_DSN. */
export const startErrorTracking = (): void => {
  if (!env.SENTRY_DSN) return;
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    // What broke and where, never what someone typed: no bodies, headers, cookies or variables.
    maxBreadcrumbs: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    beforeSend: (event) => {
      delete event.user;
      delete event.request;
      // This holds the full address, which can include an invite token. The route tag replaces it.
      delete event.transaction;
      return event;
    },
  });
};

export const captureError = (error: unknown, tags: Record<string, string | undefined> = {}): void =>
  void Sentry.captureException(error, { tags });

/** Waits for reports to go out before the process ends. */
export const flushErrors = async (): Promise<void> => void (await Sentry.flush(2000));
