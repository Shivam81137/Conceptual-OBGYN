import { randomUUID } from 'node:crypto';
import { env, getAuthReadiness, type ProductionConfigIssueCode } from '../../config/env.js';
import { isDatabaseReady } from '../../config/database.js';
import { DUMMY_DIGEST, hashPassword, verifyPassword, type PasswordDigest } from '../../models/User.js';
import { HttpError } from '../../utils/httpError.js';
import { logger } from '../../utils/logger.js';
import {
  getActionTokensRepository,
  type ActionTokensRepository,
  type AuthActionPurpose,
} from './auth.action-token.repository.js';
import {
  beginGoogleFlow,
  defaultGoogleOAuthClient,
  GoogleAuthError,
  isGoogleEnabled,
  verifyGoogleStateCookie,
  type GoogleFlowStart,
  type GoogleOAuthClient,
  type GoogleProfile,
} from './auth.google.js';
import { authMailer, type AuthMailer } from './auth.mailer.js';
import { getUsersRepository, type StoredUser, type UsersRepository } from './auth.repository.js';
import type {
  AuthSession,
  ChangePasswordBody,
  LoginBody,
  PublicUser,
  ResetPasswordBody,
  SignupBody,
  UpdateProfileBody,
} from './auth.schema.js';
import { getSessionsRepository, type SessionsRepository } from './auth.session.repository.js';
import { createOpaqueToken, hashOpaqueToken, issueToken, verifyToken } from './auth.tokens.js';

/**
 * Production auth service.
 *
 * - Access: 15-minute HS256 JWT (`token` in the response), held in memory by
 *   the client. Carries the user's tokenVersion; bumping it (password
 *   reset/change, logout-everywhere) revokes outstanding access tokens.
 * - Refresh: opaque rotating token in an HttpOnly cookie. Only its SHA-256
 *   hash is stored, in a per-sign-in family. Each refresh rotates; presenting
 *   an already-rotated/revoked token revokes the whole family (theft signal).
 * - Email verification is a flag, not a gate: unverified users can sign in.
 * - Resend-verification / forgot-password always succeed (`{ok:true}`) so the
 *   endpoints cannot be used to enumerate accounts.
 */

export interface AuthRequestMeta {
  userAgent?: string | null;
}

/** Service result for sign-in endpoints: the public session + cookie token. */
export interface IssuedSession {
  session: AuthSession;
  /** Opaque refresh token for the HttpOnly cookie. Never serialised to JSON. */
  refreshToken: string;
}

export interface AuthServiceDeps {
  users?: () => UsersRepository;
  sessions?: () => SessionsRepository;
  actionTokens?: () => ActionTokensRepository;
  mailer?: AuthMailer;
  googleClient?: GoogleOAuthClient;
}

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60_000;
const RESET_TOKEN_TTL_MS = 60 * 60_000;

const toPublic = (user: StoredUser): PublicUser => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  role: user.role,
  trackFocus: user.trackFocus,
  emailVerified: user.emailVerified,
  createdAtISO: user.createdAtISO,
});

export { toPublic as toPublicUser };

/** Same message for unknown email and wrong password — never reveal which. */
const invalidCredentials = (): HttpError => new HttpError('UNAUTHORIZED', 'Incorrect email or password.');

const invalidLink = (kind: 'verification' | 'password reset'): HttpError =>
  new HttpError('VALIDATION_ERROR', `This ${kind} link is invalid or has expired. Request a new one.`, {
    status: 400,
  });

const digestOf = (user: StoredUser | null): PasswordDigest =>
  user?.passwordHash && user.passwordSalt
    ? { passwordHash: user.passwordHash, passwordSalt: user.passwordSalt }
    : DUMMY_DIGEST;

/* ------------------------------------------------- per-account lockout --- */

/**
 * Brute-force protection per email address (on top of the per-IP rate limit):
 * after MAX_FAILURES wrong passwords the account is locked for LOCK_MS. Kept in
 * memory — good for a single instance; move to Redis/Mongo when scaling out.
 */
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60_000;
const WINDOW_MS = 15 * 60_000;
const MAX_TRACKED = 10_000;

interface FailureRecord {
  count: number;
  firstAt: number;
  lockedUntil: number;
}

const failures = new Map<string, FailureRecord>();

const isLocked = (email: string, now = Date.now()): boolean => (failures.get(email)?.lockedUntil ?? 0) > now;

const recordFailure = (email: string, now = Date.now()): void => {
  const current = failures.get(email);
  const record = !current || now - current.firstAt > WINDOW_MS ? { count: 0, firstAt: now, lockedUntil: 0 } : current;
  record.count += 1;
  if (record.count >= MAX_FAILURES) record.lockedUntil = now + LOCK_MS;
  failures.delete(email);
  failures.set(email, record);
  /* Bound memory: drop the oldest entries (Map keeps insertion order). */
  while (failures.size > MAX_TRACKED) {
    const oldest = failures.keys().next().value;
    if (oldest === undefined) break;
    failures.delete(oldest);
  }
};

const lockedError = (): HttpError =>
  new HttpError('RATE_LIMITED', 'Too many failed sign-in attempts. Please wait 15 minutes and try again.');

/* ---------------------------------------------------------------- service --- */

export class AuthService {
  private readonly users: () => UsersRepository;
  private readonly sessions: () => SessionsRepository;
  private readonly actionTokens: () => ActionTokensRepository;
  private readonly mailer: AuthMailer;
  private readonly googleClient: GoogleOAuthClient;

  public constructor(deps: AuthServiceDeps = {}) {
    this.users = deps.users ?? getUsersRepository;
    this.sessions = deps.sessions ?? getSessionsRepository;
    this.actionTokens = deps.actionTokens ?? getActionTokensRepository;
    this.mailer = deps.mailer ?? authMailer;
    this.googleClient = deps.googleClient ?? defaultGoogleOAuthClient;
  }

  /**
   * Public auth capabilities/readiness. Always answerable (even when auth is
   * degraded) so the client can tell "server up, sign-in not configured"
   * apart from "server unreachable". Issue codes only — no secret values.
   */
  public config(): {
    googleEnabled: boolean;
    authConfigured: boolean;
    authReady: boolean;
    authIssues: ProductionConfigIssueCode[];
  } {
    const readiness = getAuthReadiness(isDatabaseReady());
    return {
      googleEnabled: isGoogleEnabled(),
      authConfigured: readiness.configured,
      authReady: readiness.ready,
      authIssues: readiness.issues,
    };
  }

  /* ------------------------------------------------------------ sessions --- */

  private refreshExpiryISO(): string {
    return new Date(Date.now() + env.AUTH_REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60_000).toISOString();
  }

  /** Mints access JWT + a new refresh session (new family unless rotating). */
  private async issueSession(
    user: StoredUser,
    meta: AuthRequestMeta,
    familyId: string = randomUUID(),
  ): Promise<IssuedSession & { sessionRecordId: string }> {
    const refreshToken = createOpaqueToken();
    const record = await this.sessions().create({
      userId: user.id,
      familyId,
      tokenHash: hashOpaqueToken(refreshToken),
      expiresAtISO: this.refreshExpiryISO(),
      userAgent: meta.userAgent ? meta.userAgent.slice(0, 512) : null,
    });
    const { token, expiresAtISO } = issueToken(user.id, { tokenVersion: user.tokenVersion });
    return { session: { token, expiresAtISO, user: toPublic(user) }, refreshToken, sessionRecordId: record.id };
  }

  /* -------------------------------------------------------------- signup --- */

  public async signup(input: SignupBody, meta: AuthRequestMeta = {}): Promise<IssuedSession> {
    const repository = this.users();
    if (await repository.findByEmail(input.email)) {
      throw new HttpError('CONFLICT', 'An account with this email already exists. Try signing in instead.');
    }
    const digest = await hashPassword(input.password);
    const user = await repository.create({
      email: input.email,
      displayName: input.displayName,
      trackFocus: input.trackFocus,
      emailVerified: false,
      ...digest,
    });
    const issued = await this.issueSession(user, meta);
    /* Verification email is best-effort: signup must not fail because the
       mail provider is down; the user can resend from the client. */
    await this.dispatchVerificationEmail(user).catch((error: unknown) => {
      logger.error('failed to send verification email', {
        error: error instanceof Error ? error.message : String(error),
      });
    });
    return issued;
  }

  public async login(input: LoginBody, meta: AuthRequestMeta = {}): Promise<IssuedSession> {
    if (isLocked(input.email)) throw lockedError();
    const user = await this.users().findByEmail(input.email);
    /* Always run scrypt (dummy digest for unknown/Google-only accounts) so
       response time does not reveal whether the email exists or has a password. */
    const valid = await verifyPassword(input.password, digestOf(user));
    if (!user || !user.passwordHash || !valid) {
      recordFailure(input.email);
      if (isLocked(input.email)) throw lockedError();
      throw invalidCredentials();
    }
    failures.delete(input.email);
    /* Unverified users may sign in; emailVerified is a prompt flag, not a gate. */
    return this.issueSession(user, meta);
  }

  /**
   * Rotates the refresh cookie. Reuse of an already-rotated/revoked token
   * revokes the entire family and fails with 401.
   */
  public async refresh(refreshToken: string | undefined, meta: AuthRequestMeta = {}): Promise<IssuedSession> {
    if (!refreshToken) throw new HttpError('UNAUTHORIZED', 'Your session has expired. Please sign in again.');
    const sessions = this.sessions();
    const record = await sessions.findByTokenHash(hashOpaqueToken(refreshToken));
    if (!record) throw new HttpError('UNAUTHORIZED', 'Your session has expired. Please sign in again.');

    if (record.revokedAtISO !== null) {
      /* A revoked token was presented again: treat as theft, kill the family. */
      await sessions.revokeFamily(record.familyId);
      logger.warn('refresh token reuse detected — session family revoked', { userId: record.userId });
      throw new HttpError('UNAUTHORIZED', 'Your session is no longer valid. Please sign in again.');
    }
    if (Date.parse(record.expiresAtISO) <= Date.now()) {
      throw new HttpError('UNAUTHORIZED', 'Your session has expired. Please sign in again.');
    }

    const user = await this.users().findById(record.userId);
    if (!user) {
      await sessions.revokeFamily(record.familyId);
      throw new HttpError('UNAUTHORIZED', 'Your session is no longer valid. Please sign in again.');
    }

    const issued = await this.issueSession(user, meta, record.familyId);
    /* Atomic claim: if a parallel request already rotated this token, the
       second presentation is reuse — revoke the family (including the
       session just minted) and fail. */
    const claimed = await sessions.revokeIfActive(record.id, issued.sessionRecordId);
    if (!claimed) {
      await sessions.revokeFamily(record.familyId);
      logger.warn('concurrent refresh token reuse — session family revoked', { userId: record.userId });
      throw new HttpError('UNAUTHORIZED', 'Your session is no longer valid. Please sign in again.');
    }
    return issued;
  }

  /**
   * Revokes the presented refresh session (idempotent). Best-effort when the
   * auth store is unavailable: signing out must still clear the cookie and
   * succeed locally instead of trapping the student in a session.
   */
  public async logout(refreshToken: string | undefined): Promise<{ ok: true }> {
    if (refreshToken) {
      try {
        const sessions = this.sessions();
        const record = await sessions.findByTokenHash(hashOpaqueToken(refreshToken));
        if (record && record.revokedAtISO === null) {
          await sessions.revokeIfActive(record.id, null);
        }
      } catch (error) {
        if (error instanceof HttpError && error.status === 503) {
          logger.warn('logout could not revoke the server session (auth store unavailable)');
        } else {
          throw error;
        }
      }
    }
    return { ok: true };
  }

  /** Updates the signed-in student's display name and/or track focus. */
  public async updateProfile(userId: string, input: UpdateProfileBody): Promise<PublicUser> {
    const user = await this.users().updateProfile(userId, input);
    if (!user) throw new HttpError('UNAUTHORIZED', 'Your session is no longer valid. Please sign in again.');
    return toPublic(user);
  }

  /** Revokes every session and outstanding access tokens for the user. */
  public async logoutAll(userId: string): Promise<{ ok: true }> {
    await this.sessions().revokeAllForUser(userId);
    await this.users().incrementTokenVersion(userId);
    return { ok: true };
  }

  /** Resolves a bearer access token to the current user, or throws 401. */
  public async authenticate(token: string): Promise<PublicUser> {
    const payload = verifyToken(token);
    if (!payload) throw new HttpError('UNAUTHORIZED', 'Your session has expired. Please sign in again.');
    const user = await this.users().findById(payload.sub);
    if (!user || user.tokenVersion !== payload.tv) {
      throw new HttpError('UNAUTHORIZED', 'Your session is no longer valid. Please sign in again.');
    }
    return toPublic(user);
  }

  /* -------------------------------------------------------- action tokens --- */

  /** Issues a fresh single-use token, invalidating previous unused ones. */
  private async issueActionToken(userId: string, purpose: AuthActionPurpose, ttlMs: number): Promise<string> {
    const repository = this.actionTokens();
    await repository.invalidateUnused(userId, purpose);
    const token = createOpaqueToken();
    await repository.create({
      userId,
      purpose,
      tokenHash: hashOpaqueToken(token),
      expiresAtISO: new Date(Date.now() + ttlMs).toISOString(),
    });
    return token;
  }

  /** Finds + atomically consumes an action token, or throws a 400 link error. */
  private async consumeActionToken(token: string, purpose: AuthActionPurpose): Promise<string> {
    const repository = this.actionTokens();
    const record = await repository.findByTokenHash(hashOpaqueToken(token));
    if (!record || record.purpose !== purpose) {
      throw invalidLink(purpose === 'verify_email' ? 'verification' : 'password reset');
    }
    const consumed = await repository.consumeIfUsable(record.id, new Date().toISOString());
    if (!consumed) throw invalidLink(purpose === 'verify_email' ? 'verification' : 'password reset');
    return record.userId;
  }

  private dispatchEmail(send: () => Promise<void>): void {
    /* Fire-and-forget: mail latency/failure must not change endpoint timing
       (account-enumeration) or fail the request. */
    try {
      void send().catch((error: unknown) => {
        logger.error('failed to send auth email', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    } catch (error) {
      logger.error('failed to send auth email', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async dispatchVerificationEmail(user: StoredUser): Promise<void> {
    const token = await this.issueActionToken(user.id, 'verify_email', VERIFY_TOKEN_TTL_MS);
    const link = `${env.APP_URL}/?verify_token=${encodeURIComponent(token)}`;
    this.dispatchEmail(() => this.mailer.sendVerificationEmail(user.email, link));
  }

  private async dispatchPasswordResetEmail(user: StoredUser): Promise<void> {
    const token = await this.issueActionToken(user.id, 'password_reset', RESET_TOKEN_TTL_MS);
    const link = `${env.APP_URL}/?reset_token=${encodeURIComponent(token)}`;
    this.dispatchEmail(() => this.mailer.sendPasswordResetEmail(user.email, link));
  }

  /* ---------------------------------------------------- email verification --- */

  public async verifyEmail(token: string): Promise<{ ok: true; emailVerified: true; user: PublicUser }> {
    const userId = await this.consumeActionToken(token, 'verify_email');
    const user = await this.users().markEmailVerified(userId);
    if (!user) throw invalidLink('verification');
    return { ok: true, emailVerified: true, user: toPublic(user) };
  }

  /** Always `{ok:true}` — never reveals whether the email is registered. */
  public async resendVerification(email: string): Promise<{ ok: true }> {
    const user = await this.users().findByEmail(email);
    if (user && !user.emailVerified) {
      await this.dispatchVerificationEmail(user).catch((error: unknown) => {
        logger.error('failed to issue verification token', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
    return { ok: true };
  }

  /* ------------------------------------------------------- password reset --- */

  /** Always `{ok:true}` — never reveals whether the email is registered. */
  public async forgotPassword(email: string): Promise<{ ok: true }> {
    const user = await this.users().findByEmail(email);
    if (user) {
      await this.dispatchPasswordResetEmail(user).catch((error: unknown) => {
        logger.error('failed to issue password reset token', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }
    return { ok: true };
  }

  /**
   * Sets a new password from an emailed token (also how Google-only accounts
   * add a password). Revokes every session and outstanding access token;
   * proving inbox control also marks the email verified.
   */
  public async resetPassword(input: ResetPasswordBody): Promise<{ ok: true }> {
    const digest = await hashPassword(input.password);
    const userId = await this.consumeActionToken(input.token, 'password_reset');
    const user = await this.users().updatePassword(userId, digest);
    if (!user) throw invalidLink('password reset');
    if (!user.emailVerified) await this.users().markEmailVerified(userId);
    await this.sessions().revokeAllForUser(userId);
    failures.delete(user.email);
    return { ok: true };
  }

  /**
   * Changes the password for a signed-in user. Revokes ALL sessions (including
   * this device's refresh cookie, which the controller clears) and bumps
   * tokenVersion, so the client must sign in again with the new password.
   */
  public async changePassword(userId: string, input: ChangePasswordBody): Promise<{ ok: true }> {
    const user = await this.users().findById(userId);
    if (!user) throw new HttpError('UNAUTHORIZED', 'Your session is no longer valid. Please sign in again.');
    if (!user.passwordHash) {
      throw new HttpError(
        'VALIDATION_ERROR',
        'This account signs in with Google and has no password yet. Use "Forgot password" to set one.',
        { status: 400 },
      );
    }
    if (isLocked(user.email)) throw lockedError();
    const valid = await verifyPassword(input.currentPassword, digestOf(user));
    if (!valid) {
      recordFailure(user.email);
      throw new HttpError('UNAUTHORIZED', 'Your current password is incorrect.');
    }
    const digest = await hashPassword(input.newPassword);
    await this.users().updatePassword(userId, digest);
    await this.sessions().revokeAllForUser(userId);
    failures.delete(user.email);
    return { ok: true };
  }

  /* --------------------------------------------------------------- google --- */

  /** Starts the Google flow; throws GoogleAuthError('google_not_configured'). */
  public beginGoogle(): GoogleFlowStart {
    return beginGoogleFlow();
  }

  /**
   * Completes the Google flow: verifies state, exchanges the code, requires a
   * Google-verified email, then finds by googleId, links by verified email, or
   * creates a password-less account.
   */
  public async googleCallback(
    code: string | undefined,
    state: string | undefined,
    stateCookieValue: string | undefined,
    meta: AuthRequestMeta = {},
  ): Promise<IssuedSession> {
    if (!isGoogleEnabled()) throw new GoogleAuthError('google_not_configured');
    const verifiedState = verifyGoogleStateCookie(stateCookieValue, state);
    if (!verifiedState) throw new GoogleAuthError('google_state_mismatch');
    if (!code) throw new GoogleAuthError('google_failed');

    const { accessToken } = await this.googleClient.exchangeCode(code, verifiedState.codeVerifier);
    const profile = await this.googleClient.fetchUserInfo(accessToken);
    if (!profile.emailVerified) throw new GoogleAuthError('google_email_unverified');

    const user = await this.resolveGoogleUser(profile);
    failures.delete(user.email);
    return this.issueSession(user, meta);
  }

  private async resolveGoogleUser(profile: GoogleProfile): Promise<StoredUser> {
    const repository = this.users();

    const byGoogleId = await repository.findByGoogleId(profile.googleId);
    if (byGoogleId) {
      if (!byGoogleId.emailVerified) {
        return (await repository.markEmailVerified(byGoogleId.id)) ?? byGoogleId;
      }
      return byGoogleId;
    }

    const byEmail = await repository.findByEmail(profile.email);
    if (byEmail) {
      if (byEmail.googleId && byEmail.googleId !== profile.googleId) {
        throw new GoogleAuthError('google_account_conflict');
      }
      /* Safe to link: Google has verified ownership of this exact email. */
      const linked = await repository.linkGoogle(byEmail.id, profile.googleId);
      if (!linked) throw new GoogleAuthError('google_failed');
      return linked;
    }

    const displayName = googleDisplayName(profile);
    try {
      return await repository.create({
        email: profile.email,
        displayName,
        trackFocus: 'NEET_PG',
        emailVerified: true,
        googleId: profile.googleId,
        passwordHash: null,
        passwordSalt: null,
      });
    } catch (error) {
      /* Lost a create race (double callback): re-resolve instead of failing. */
      if (error instanceof HttpError && error.code === 'CONFLICT') {
        const raced = (await repository.findByGoogleId(profile.googleId)) ?? (await repository.findByEmail(profile.email));
        if (raced && !raced.googleId) {
          return (await repository.linkGoogle(raced.id, profile.googleId)) ?? raced;
        }
        if (raced) return raced;
      }
      throw error;
    }
  }
}

const googleDisplayName = (profile: GoogleProfile): string => {
  const fromName = profile.name?.trim().slice(0, 80);
  if (fromName && fromName.length >= 2) return fromName;
  const prefix = (profile.email.split('@')[0] ?? '').trim().slice(0, 80);
  return prefix.length >= 2 ? prefix : 'Student';
};

export const authService = new AuthService();
