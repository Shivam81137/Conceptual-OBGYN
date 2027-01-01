import compression from 'compression';
import cors, { type CorsOptions } from 'cors';
import express, { type Application, type Request, type Response } from 'express';
import helmet from 'helmet';
import { env, getAuthReadiness, isOriginAllowed } from './config/env.js';
import { getDatabaseStatus } from './config/database.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestContext } from './middleware/requestContext.js';
import { createApiRouter } from './routes/index.js';
import { tracksService } from './modules/tracks/tracks.service.js';
import { HttpError } from './utils/httpError.js';
import { logger } from './utils/logger.js';

/**
 * Builds the Express application.
 * Kept separate from `index.ts` (process lifecycle) so the app can be imported by
 * supertest-style integration tests without binding a port.
 */
export const createApp = (): Application => {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  /* --------------------------------------------------------------- security */
  /* The API only ever returns JSON, so it can use the strictest policy:
     nothing may load, nothing may frame it, no referrer leaks. */
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { 'default-src': ["'none'"], 'frame-ancestors': ["'none'"], 'base-uri': ["'none'"], 'form-action': ["'none'"] },
      },
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'no-referrer' },
      strictTransportSecurity: env.isProduction ? { maxAge: 63_072_000, includeSubDomains: true, preload: true } : false,
    }),
  );

  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // same-origin / server-to-server / curl
      if (isOriginAllowed(origin)) return callback(null, true);
      /* Loud server-side: a missing CORS_ORIGINS entry looks exactly like
         "could not reach the server" in the browser, so name the origin the
         operator needs to allow. Never reflect it back with credentials. */
      logger.warn('cors origin denied', {
        origin: origin.slice(0, 200),
        hint: 'add this exact origin to CORS_ORIGINS (or set APP_URL to it) on the server',
      });
      /* A proper HttpError (403) instead of a generic Error: the previous
         behaviour surfaced CORS denials as 500 INTERNAL_ERROR envelopes and
         logged them as >=500 failures. */
      return callback(new HttpError('VALIDATION_ERROR', `Origin ${origin} is not permitted by the CORS policy.`, { status: 403 }));
    },
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'RateLimit-Remaining', 'RateLimit-Reset'],
    /* Credentialed for the HttpOnly refresh cookie. Safe because origin is
       reflected only from the exact allowlist above (production drops
       wildcard/invalid CORS_ORIGINS entries — see config/env.ts). */
    credentials: true,
    maxAge: 86_400,
  };

  /* Request id first, so even CORS and body-parser failures are logged and traceable. */
  app.use(requestContext());
  app.use(cors(corsOptions));
  app.use(compression());
  /* Study-history sync carries the whole study state, so it alone gets a larger body. */
  app.use(`${env.API_PREFIX}/history`, express.json({ limit: env.HISTORY_BODY_LIMIT, strict: true }));
  app.use(express.json({ limit: env.JSON_BODY_LIMIT, strict: true }));

  /* ----------------------------------------------------------------- health */
  app.get('/health', (_req: Request, res: Response) => {
    const database = getDatabaseStatus();
    res.setHeader('Cache-Control', 'no-store');
    /*
     * Health is 200 whenever the process is up — even when auth is degraded
     * by missing configuration — so the platform keeps this deploy serving
     * instead of crash-looping behind a stale version. `auth` reports
     * readiness + issue codes only (no secrets, no database error text), so
     * "login cannot reach the server" is diagnosable from this one response.
     */
    const auth = getAuthReadiness(database.ready);
    /* AI readiness by env var NAME only (never values): a missing provider
       key degrades the studio to its offline library, it must not look like
       a broken deploy. */
    const ai = {
      liveProviderConfigured: Boolean(
        env.OMNIROUTE_API_KEY || env.GEMINI_API_KEY || env.OPENROUTER_API_KEY || env.GROQ_API_KEY,
      ),
      pollinationsEnabled: env.POLLINATIONS_ENABLED,
      missingLiveProviderKeys: [
        ...(env.OMNIROUTE_API_KEY ? [] : ['OMNIROUTE_API_KEY']),
        ...(env.GEMINI_API_KEY ? [] : ['GEMINI_API_KEY']),
        ...(env.OPENROUTER_API_KEY ? [] : ['OPENROUTER_API_KEY']),
        ...(env.GROQ_API_KEY ? [] : ['GROQ_API_KEY']),
      ],
    };
    if (env.isProduction) {
      res.status(200).json({
        success: true,
        service: 'conceptual-obgyn-api',
        database: { ready: database.ready },
        auth,
        ai,
      });
      return;
    }
    res.status(200).json({
      success: true,
      service: 'conceptual-obgyn-api',
      version: '1.0.0',
      uptimeSeconds: Number(process.uptime().toFixed(2)),
      environment: env.NODE_ENV,
      database,
      auth,
      ai,
      revisionRepository: tracksService.repositoryKind,
    });
  });

  /* -------------------------------------------------------------------- api */
  app.use(env.API_PREFIX, createApiRouter());

  if (!env.isProduction) {
    app.get('/', (_req: Request, res: Response) => {
      res.json({
        success: true,
        service: 'Conceptual OBGYN intelligence API',
        apiPrefix: env.API_PREFIX,
        endpoints: [
          `${env.API_PREFIX}/auth/config`,
          `${env.API_PREFIX}/auth/signup`,
          `${env.API_PREFIX}/auth/login`,
          `${env.API_PREFIX}/auth/refresh`,
          `${env.API_PREFIX}/auth/me`,
          `${env.API_PREFIX}/auth/google`,
          `${env.API_PREFIX}/history`,
          `${env.API_PREFIX}/tracks/summary`,
          `${env.API_PREFIX}/tracks/health`,
          `${env.API_PREFIX}/revision/modules`,
          `${env.API_PREFIX}/revision/reviews`,
          `${env.API_PREFIX}/ai/summarise`,
          `${env.API_PREFIX}/ai/search`,
          `${env.API_PREFIX}/ai/obgyn-assist`,
        ],
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler());

  return app;
};

export default createApp;
