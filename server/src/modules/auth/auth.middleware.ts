import type { RequestHandler } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { HttpError } from '../../utils/httpError.js';
import type { UserRole } from './auth.schema.js';
import { assertAuthStoreAvailable } from './auth.repository.js';
import { authService } from './auth.service.js';

/**
 * Fails auth endpoints fast with a clear 503 (AUTH_NOT_CONFIGURED /
 * DATABASE_UNAVAILABLE) when the auth store cannot safely operate in
 * production — instead of each handler discovering it differently, or the
 * request looking like a network failure to the client.
 */
export const requireAuthStore: RequestHandler = (_req, _res, next) => {
  try {
    assertAuthStoreAvailable();
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Protects a route: requires `Authorization: Bearer <access token>` and
 * attaches the student to `req.user`. Use on any feature that needs an account
 * (progress sync, saved pearls, …). Expired access tokens get a 401; the
 * client refreshes via the cookie and retries.
 */
export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const header = req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match?.[1]) throw new HttpError('UNAUTHORIZED', 'Sign in to continue.');
  req.user = await authService.authenticate(match[1]);
  next();
});

/**
 * Role gate; compose after requireAuth:
 *   router.get('/admin/…', requireAuth, requireRole('admin'), handler)
 * Roles are only ever assigned server-side (signup/Google always create
 * `student`); promote mentors/admins directly in the database.
 */
export const requireRole =
  (...roles: UserRole[]): RequestHandler =>
  asyncHandler(async (req, _res, next) => {
    if (!req.user) throw new HttpError('UNAUTHORIZED', 'Sign in to continue.');
    if (!roles.includes(req.user.role)) {
      throw new HttpError('FORBIDDEN', 'You do not have access to this resource.');
    }
    next();
  });
