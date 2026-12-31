import type { Request, RequestHandler, Response } from 'express';
import { env } from '../../config/env.js';
import { asyncHandler } from '../../middleware/asyncHandler.js';
import { logger } from '../../utils/logger.js';
import {
  clearOauthStateCookie,
  clearRefreshCookie,
  oauthStateCookie,
  oauthStateCookieName,
  parseCookies,
  refreshCookie,
  refreshCookieName,
} from './auth.cookies.js';
import { GoogleAuthError } from './auth.google.js';
import { authService, type AuthRequestMeta, type AuthService, type IssuedSession } from './auth.service.js';
import type {
  ChangePasswordBody,
  EmailOnlyBody,
  LoginBody,
  ResetPasswordBody,
  SignupBody,
  UpdateProfileBody,
  VerifyEmailBody,
} from './auth.schema.js';

const envelope = <T>(requestId: string, data: T) => ({ success: true as const, requestId, data });

const metaOf = (req: Request): AuthRequestMeta => ({ userAgent: req.header('user-agent') ?? null });

const refreshTokenOf = (req: Request): string | undefined => parseCookies(req.header('cookie'))[refreshCookieName()];

/** Every auth response is uncacheable (also set by router middleware for errors). */
export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};

/** Pure HTTP adapter: validated body/cookies → service → envelope + Set-Cookie. */
export class AuthController {
  public constructor(private readonly service: AuthService = authService) {}

  private sendSession(req: Request, res: Response, status: number, issued: IssuedSession): void {
    res.append('Set-Cookie', refreshCookie(issued.refreshToken));
    res.status(status).json(envelope(req.requestId, issued.session));
  }

  public readonly config: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(envelope(req.requestId, this.service.config()));
  });

  public readonly signup: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const issued = await this.service.signup(req.body as SignupBody, metaOf(req));
    this.sendSession(req, res, 201, issued);
  });

  public readonly login: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const issued = await this.service.login(req.body as LoginBody, metaOf(req));
    this.sendSession(req, res, 200, issued);
  });

  public readonly refresh: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const issued = await this.service.refresh(refreshTokenOf(req), metaOf(req));
    this.sendSession(req, res, 200, issued);
  });

  public readonly logout: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.service.logout(refreshTokenOf(req));
    res.append('Set-Cookie', clearRefreshCookie());
    res.status(200).json(envelope(req.requestId, result));
  });

  public readonly logoutAll: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.service.logoutAll(req.user?.id as string);
    res.append('Set-Cookie', clearRefreshCookie());
    res.status(200).json(envelope(req.requestId, result));
  });

  public readonly me: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    res.status(200).json(envelope(req.requestId, { user: req.user }));
  });

  /** PATCH /auth/me → { user } with the persisted profile. */
  public readonly updateMe: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const user = await this.service.updateProfile(req.user?.id as string, req.body as UpdateProfileBody);
    res.status(200).json(envelope(req.requestId, { user }));
  });

  public readonly verifyEmail: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.service.verifyEmail((req.body as VerifyEmailBody).token);
    res.status(200).json(envelope(req.requestId, result));
  });

  public readonly resendVerification: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.service.resendVerification((req.body as EmailOnlyBody).email);
    res.status(200).json(envelope(req.requestId, result));
  });

  public readonly forgotPassword: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.service.forgotPassword((req.body as EmailOnlyBody).email);
    res.status(200).json(envelope(req.requestId, result));
  });

  public readonly resetPassword: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.service.resetPassword(req.body as ResetPasswordBody);
    /* All sessions were revoked; make sure this browser drops its cookie too. */
    res.append('Set-Cookie', clearRefreshCookie());
    res.status(200).json(envelope(req.requestId, result));
  });

  public readonly changePassword: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    const result = await this.service.changePassword(req.user?.id as string, req.body as ChangePasswordBody);
    /* All sessions revoked (see service): client signs in with the new password. */
    res.append('Set-Cookie', clearRefreshCookie());
    res.status(200).json(envelope(req.requestId, result));
  });

  /** 302 to Google, or a clean 503 JSON envelope when not configured. */
  public readonly google: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    try {
      const flow = this.service.beginGoogle();
      res.append('Set-Cookie', oauthStateCookie(flow.stateCookieValue));
      res.redirect(302, flow.url);
    } catch (error) {
      if (error instanceof GoogleAuthError && error.safeCode === 'google_not_configured') {
        res.status(503).json({
          success: false as const,
          requestId: req.requestId,
          error: { code: 'AUTH_NOT_CONFIGURED', message: 'Google sign-in is not configured.' },
        });
        return;
      }
      throw error;
    }
  });

  /**
   * Google callback. Always redirects back to the client: success sets the
   * refresh cookie and lands on `APP_URL/?auth=google` (client then calls
   * POST /auth/refresh for an access token); failure lands on
   * `APP_URL/?auth_error=<safe code>` with no internal detail.
   */
  public readonly googleCallback: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
    res.append('Set-Cookie', clearOauthStateCookie());
    const query = req.query as Record<string, unknown>;
    const asString = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);
    try {
      if (typeof query.error === 'string') {
        throw new GoogleAuthError(query.error === 'access_denied' ? 'google_denied' : 'google_failed');
      }
      const cookies = parseCookies(req.header('cookie'));
      const issued = await this.service.googleCallback(
        asString(query.code),
        asString(query.state),
        cookies[oauthStateCookieName()],
        metaOf(req),
      );
      res.append('Set-Cookie', refreshCookie(issued.refreshToken));
      res.redirect(302, `${env.APP_URL}/?auth=google`);
    } catch (error) {
      const safeCode = error instanceof GoogleAuthError ? error.safeCode : 'google_failed';
      if (!(error instanceof GoogleAuthError)) {
        logger.error('google callback failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      res.redirect(302, `${env.APP_URL}/?auth_error=${safeCode}`);
    }
  });
}

export const authController = new AuthController();
