import { Router, type RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import { authController, noStore } from './auth.controller.js';
import { requireAuth, requireAuthStore } from './auth.middleware.js';
import {
  changePasswordBodySchema,
  emailOnlyBodySchema,
  loginBodySchema,
  resetPasswordBodySchema,
  signupBodySchema,
  updateProfileBodySchema,
  verifyEmailBodySchema,
} from './auth.schema.js';

export interface AuthRateLimiters {
  /** Credential/action endpoints (30/15min/IP). */
  credential: RequestHandler;
  /** Refresh/logout cookie rotation (120/15min/IP). */
  refresh: RequestHandler;
  /** Cheap reads: config, me, Google start. */
  read: RequestHandler;
}

/**
 * Auth surface (mounted at `<API_PREFIX>/auth`). All responses are
 * `Cache-Control: no-store`. See AUTHENTICATION.md for the full contract.
 *
 *   GET  /config               → { googleEnabled, authConfigured, authReady, authIssues }
 *   (all routes below except /config, /logout and /google/callback answer
 *    503 AUTH_NOT_CONFIGURED / DATABASE_UNAVAILABLE when the production auth
 *    store cannot operate — see requireAuthStore)
 *   POST /signup               → AuthSession + refresh cookie (201)
 *   POST /login                → AuthSession + refresh cookie
 *   POST /refresh              → rotated AuthSession + refresh cookie
 *   POST /logout               → { ok } revokes cookie session, clears cookie
 *   POST /logout-all           → { ok } (Bearer) revokes everything
 *   GET  /me                   → { user } (Bearer)
 *   PATCH /me                  → { user } update displayName/trackFocus (Bearer)
 *   POST /verify-email         → { ok, emailVerified, user }
 *   POST /resend-verification  → { ok } always (no enumeration)
 *   POST /forgot-password      → { ok } always (no enumeration)
 *   POST /reset-password       → { ok } revokes all sessions, clears cookie
 *   POST /change-password      → { ok } (Bearer) revokes all, clears cookie
 *   GET  /google               → 302 to Google (or 503 JSON if unconfigured)
 *   GET  /google/callback      → 302 APP_URL/?auth=google | ?auth_error=<code>
 */
export const createAuthRouter = (limiters: AuthRateLimiters): Router => {
  const router = Router();
  router.use(noStore);

  /* Always answerable: tells the client whether auth is configured/ready. */
  router.get('/config', limiters.read, authController.config);
  /* Logout stays best-effort (clears the cookie) even if the store is down. */
  router.post('/logout', limiters.refresh, authController.logout);
  /* The Google callback keeps its redirect contract; failures land on
     APP_URL/?auth_error=<safe code> instead of a JSON 503. */
  router.get('/google/callback', limiters.credential, authController.googleCallback);

  router.use(requireAuthStore);

  router.post('/signup', limiters.credential, validate({ body: signupBodySchema }), authController.signup);
  router.post('/login', limiters.credential, validate({ body: loginBodySchema }), authController.login);
  router.post('/refresh', limiters.refresh, authController.refresh);
  router.post('/logout-all', limiters.credential, requireAuth, authController.logoutAll);
  router.get('/me', limiters.read, requireAuth, authController.me);
  router.patch(
    '/me',
    limiters.credential,
    requireAuth,
    validate({ body: updateProfileBodySchema }),
    authController.updateMe,
  );

  router.post(
    '/verify-email',
    limiters.credential,
    validate({ body: verifyEmailBodySchema }),
    authController.verifyEmail,
  );
  router.post(
    '/resend-verification',
    limiters.credential,
    validate({ body: emailOnlyBodySchema }),
    authController.resendVerification,
  );
  router.post(
    '/forgot-password',
    limiters.credential,
    validate({ body: emailOnlyBodySchema }),
    authController.forgotPassword,
  );
  router.post(
    '/reset-password',
    limiters.credential,
    validate({ body: resetPasswordBodySchema }),
    authController.resetPassword,
  );
  router.post(
    '/change-password',
    limiters.credential,
    requireAuth,
    validate({ body: changePasswordBodySchema }),
    authController.changePassword,
  );

  router.get('/google', limiters.read, authController.google);

  return router;
};

export default createAuthRouter;
