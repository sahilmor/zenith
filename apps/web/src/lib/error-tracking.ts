import { cleanUrl } from './clean-url';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** Loads Sentry when it is set up. Without NEXT_PUBLIC_SENTRY_DSN nothing is downloaded or sent. */
const sentry =
  dsn && typeof window !== 'undefined'
    ? import('@sentry/browser').then((Sentry) => {
        Sentry.init({
          dsn,
          environment: process.env.NODE_ENV,
          // What broke and where, never who it was or what was on their board.
          maxBreadcrumbs: 0,
          dataCollection: {
            userInfo: false,
            cookies: false,
            httpHeaders: { request: false, response: false },
            httpBodies: [],
            urlQueryParams: false,
            stackFrameVariables: false,
          },
          beforeSend: (event) => {
            const { user: _user, request, ...rest } = event;
            void _user;
            return request?.url ? { ...rest, request: { url: cleanUrl(request.url) } } : rest;
          },
        });
        return Sentry;
      })
    : null;

/** For errors caught by an error page, which the browser itself does not report. */
export const reportError = (error: unknown): void => {
  void sentry?.then((Sentry) => Sentry.captureException(error)).catch(() => undefined);
};
