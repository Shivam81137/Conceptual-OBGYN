import type { Server } from 'node:http';
import { createApp } from './app.js';
import { env, getAuthReadiness } from './config/env.js';
import { connectDatabase, disconnectDatabase, getDatabaseStatus } from './config/database.js';
import { logger } from './utils/logger.js';
import { AuthActionTokenModel } from './models/AuthActionToken.js';
import { AuthSessionModel } from './models/AuthSession.js';
import { UserModel } from './models/User.js';
import { StudyEventModel, StudyStateModel } from './models/StudyHistory.js';

/**
 * Process lifecycle: listen first → connect in the background → graceful
 * shutdown.
 *
 * Listening must never wait on MongoDB: with an unreachable database the old
 * connect-then-listen order spent tens of seconds in connection retries
 * before binding the port, so the platform health check failed and the deploy
 * looked dead. Now /health answers immediately (reporting auth readiness),
 * content serves from the seed snapshot, and auth/history answer a clear 503
 * until the database is connected. A fresh clone always boots.
 */
const connectInBackground = async (): Promise<void> => {
  const database = await connectDatabase();

  if (!database.ready) {
    logger.warn('starting in seed mode', { reason: database.reason ?? 'database not connected' });
    if (env.isProduction) {
      logger.error('auth/history unavailable until MongoDB connects', {
        auth: getAuthReadiness(false),
      });
    }
    return;
  }

  /*
   * autoIndex is off in production, but auth correctness depends on its
   * indexes (unique email/googleId/token hashes, TTL cleanup) and history
   * lookups on theirs. Ensure them explicitly; createIndexes only adds
   * missing indexes, never drops.
   */
  try {
    await Promise.all([
      UserModel.createIndexes(),
      AuthSessionModel.createIndexes(),
      AuthActionTokenModel.createIndexes(),
      StudyStateModel.createIndexes(),
      StudyEventModel.createIndexes(),
    ]);
  } catch (error) {
    logger.error('failed to ensure auth/history indexes', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
  logger.info('database ready', { auth: getAuthReadiness(true) });
};

const bootstrap = (): void => {
  if (env.productionIssues.length > 0) {
    logger.error('production configuration issues (API booting degraded)', {
      issues: env.productionIssues.map((issue) => issue.code),
    });
  }

  const app = createApp();
  const server: Server = app.listen(env.PORT, () => {
    logger.info('conceptual-obgyn api listening', {
      port: env.PORT,
      environment: env.NODE_ENV,
      apiPrefix: env.API_PREFIX,
      auth: getAuthReadiness(getDatabaseStatus().ready),
      url: `http://localhost:${env.PORT}${env.API_PREFIX}/tracks/summary`,
    });
  });

  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 70_000;

  void connectInBackground().catch((error: unknown) => {
    logger.error('database connection failed', {
      message: error instanceof Error ? error.message : String(error),
    });
  });

  let shuttingDown = false;

  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('shutdown signal received', { signal });

    const forceExit = setTimeout(() => {
      logger.error('forced shutdown after 10s window');
      process.exit(1);
    }, 10_000);
    forceExit.unref();

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
    logger.info('shutdown complete', { database: getDatabaseStatus().state });
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error('unhandled promise rejection', { reason: reason instanceof Error ? reason.message : String(reason) });
  });
  process.on('uncaughtException', (error) => {
    logger.error('uncaught exception — exiting', { message: error.message, stack: error.stack?.split('\n').slice(0, 3).join(' | ') });
    process.exit(1);
  });
};

try {
  bootstrap();
} catch (error) {
  logger.error('fatal boot error', { message: error instanceof Error ? error.message : String(error) });
  process.exit(1);
}
