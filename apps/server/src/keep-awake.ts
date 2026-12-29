import { env } from './config/env.js';
import { logger } from './utils/logger.js';

// Two calls in a row may fail before the 15 minutes are over.
const every = 5 * 60_000;

/**
 * Render's free plan puts a server to sleep after 15 minutes without a request from outside, and
 * often does not wake it for the next one. While it sleeps, no emails or notifications go out. So
 * the server calls its own public address, which counts as a request from outside.
 */
export const keepAwake = (): void => {
  const address = env.RENDER_EXTERNAL_URL;
  if (!address) return;
  setInterval(() => {
    fetch(`${address}/health/live`, { signal: AbortSignal.timeout(30_000) }).catch(
      (error: unknown) =>
        logger.warn('The call that keeps the server awake failed', {
          error: error instanceof Error ? error.message : String(error),
        }),
    );
  }, every).unref();
};
