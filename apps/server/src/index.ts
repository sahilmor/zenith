import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { captureError, flushErrors, startErrorTracking } from './error-tracking.js';
import { connectDatabase, disconnectDatabase } from './db/connection.js';
import { startEmailRounds } from './features/emails/email-rounds.js';
import { numberOldTasks } from './features/tasks/number-old-tasks.js';
import { hashOldInvitationTokens } from './features/workspaces/invitation-token.js';
import { initializeSocketServer } from './sockets/index.js';
import { logger } from './utils/logger.js';

interface ListenError extends Error {
  readonly code?: string;
}

const listen = (httpServer: ReturnType<typeof createServer>, port: number): Promise<void> =>
  new Promise((resolve, reject) => {
    const onError = (error: Error): void => {
      httpServer.off('listening', onListening);
      reject(error);
    };
    const onListening = (): void => {
      httpServer.off('error', onError);
      resolve();
    };

    httpServer.once('error', onError);
    httpServer.once('listening', onListening);
    httpServer.listen(port);
  });

/**
 * Render's free plan stops the server after 15 minutes without a request. One to its own public
 * address counts, and every 5 minutes leaves room for two to fail. Delete this on a paid plan.
 */
const stayAwake = (): void => {
  const address = env.RENDER_EXTERNAL_URL;
  if (!address) return;
  setInterval(
    () => void fetch(`${address}/health/live`).catch(() => undefined),
    5 * 60_000,
  ).unref();
};

const startServer = async (): Promise<void> => {
  startErrorTracking();
  let databaseConnected = false;

  await connectDatabase();
  databaseConnected = true;
  const numbered = await numberOldTasks();
  if (numbered) logger.info(`Gave card numbers to ${numbered} older cards`);
  const hashed = await hashOldInvitationTokens();
  if (hashed) logger.info(`Hashed the codes of ${hashed} older invites`);
  const app = createApp();
  const httpServer = createServer(app);
  const io = initializeSocketServer(httpServer);

  try {
    await listen(httpServer, env.PORT);
    logger.info(`Server listening on port ${env.PORT}`);
    startEmailRounds();
    stayAwake();
  } catch (error) {
    const listenError = error as ListenError;
    if (listenError.code === 'EADDRINUSE') {
      logger.error(`Port ${env.PORT} is already in use`, {
        port: env.PORT,
        hint: `Stop the existing process or start with a different PORT, for example PORT=${env.PORT + 1} npm run dev.`,
      });
    } else {
      logger.error('HTTP server failed to start', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    io.close();
    if (databaseConnected) await disconnectDatabase();
    process.exit(1);
  }

  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    logger.info('Graceful shutdown started', { signal });
    io.close();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
};

void startServer().catch(async (error) => {
  captureError(error, { route: 'startup' });
  await flushErrors();
  logger.error('Server startup failed', {
    error: error instanceof Error ? error.message : String(error),
  });
  process.exit(1);
});
