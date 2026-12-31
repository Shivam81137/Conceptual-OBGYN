import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import type { ErrorEnvelope } from './errorHandler.js';

/**
 * Tiers: a generous read limiter for the revision endpoints (cheap, heavily
 * cached by Workbox), a tight limiter for the AI pipeline (real compute cost),
 * a tight credential limiter for auth, and a much more generous refresh
 * limiter — every signed-in client refreshes roughly every 15 minutes, and
 * many students can share one NAT IP, so refresh must not share the
 * credential budget. Per-account login lockout lives in the auth service.
 */
export interface RateLimiters {
  read: RequestHandler;
  ai: RequestHandler;
  /** Signup/login/password/email-action endpoints: 30 per 15 minutes per IP. */
  auth: RequestHandler;
  /** Refresh/logout (cookie rotation): 120 per 15 minutes per IP. */
  authRefresh: RequestHandler;
}

const authLimitHandler =
  (message: string) =>
  (req: Parameters<RateLimitRequestHandler>[0], res: Parameters<RateLimitRequestHandler>[1]): void => {
    const envelope: ErrorEnvelope = {
      success: false,
      requestId: req.requestId ?? 'unknown',
      error: { code: 'RATE_LIMITED', message },
    };
    res.status(429).json(envelope);
  };

export const createRateLimiters = (): RateLimiters => {
  const read: RateLimitRequestHandler = rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    limit: env.RATE_LIMIT_MAX,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    handler: (req, res) => {
      const envelope: ErrorEnvelope = {
        success: false,
        requestId: req.requestId ?? 'unknown',
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many revision requests — the offline vault will serve you until the window resets.',
        },
      };
      res.status(429).json(envelope);
    },
  });

  const ai: RateLimitRequestHandler = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    handler: (req, res) => {
      const envelope: ErrorEnvelope = {
        success: false,
        requestId: req.requestId ?? 'unknown',
        error: { code: 'RATE_LIMITED', message: 'Summarisation quota reached for this minute.' },
      };
      res.status(429).json(envelope);
    },
  });

  /* Credential endpoints: tight window to blunt brute-force and signup spam. */
  const auth: RateLimitRequestHandler = rateLimit({
    windowMs: 15 * 60_000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    handler: authLimitHandler('Too many sign-in attempts. Please wait a few minutes and try again.'),
  });

  /* Refresh rotation happens automatically for every active client. */
  const authRefresh: RateLimitRequestHandler = rateLimit({
    windowMs: 15 * 60_000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    handler: authLimitHandler('Too many session refresh attempts. Please wait a few minutes and try again.'),
  });

  return { read, ai, auth, authRefresh };
};
