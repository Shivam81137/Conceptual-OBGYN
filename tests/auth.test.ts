import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/*
 * Point the file-store repositories at a throwaway directory BEFORE any
 * server module (and therefore env.ts) is imported. No Mongo, no network.
 */
const testDir = vi.hoisted(() => {
  const dir = `/tmp/conceptual-obgyn-auth-test-${process.pid}-${Math.floor(Math.random() * 1e9)}`;
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'silent';
  process.env.AUTH_JWT_SECRET = 'test-only-secret-that-is-at-least-32-chars-long';
  process.env.APP_URL = 'http://localhost:5173';
  process.env.CORS_ORIGINS = 'http://localhost:5173';
  process.env.AUTH_FILE_STORE_PATH = `${dir}/users.json`;
  process.env.AUTH_SESSION_FILE_STORE_PATH = `${dir}/sessions.json`;
  process.env.AUTH_ACTION_TOKEN_FILE_STORE_PATH = `${dir}/auth-tokens.json`;
  delete process.env.MONGODB_URI;
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;
  delete process.env.RESEND_API_KEY;
  delete process.env.AUTH_EMAIL_FROM;
  return dir;
});

import { mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createApp } from '../server/src/app';
import { env, validateProductionEnv, type ProductionEnvInput } from '../server/src/config/env';
import { hashPassword } from '../server/src/models/User';
import { refreshCookie } from '../server/src/modules/auth/auth.cookies';
import { GoogleAuthError } from '../server/src/modules/auth/auth.google';
import { createAuthMailer, type AuthMailer } from '../server/src/modules/auth/auth.mailer';
import { requireRole } from '../server/src/modules/auth/auth.middleware';
import { getUsersRepository } from '../server/src/modules/auth/auth.repository';
import { AuthService } from '../server/src/modules/auth/auth.service';
import { issueToken, verifyToken } from '../server/src/modules/auth/auth.tokens';
import { HttpError } from '../server/src/utils/httpError';

interface SentEmail {
  kind: 'verify' | 'reset';
  email: string;
  link: string;
}

class FakeMailer implements AuthMailer {
  public readonly sent: SentEmail[] = [];

  public async sendVerificationEmail(email: string, link: string): Promise<void> {
    this.sent.push({ kind: 'verify', email, link });
  }

  public async sendPasswordResetEmail(email: string, link: string): Promise<void> {
    this.sent.push({ kind: 'reset', email, link });
  }

  public lastToken(kind: SentEmail['kind'], email: string): string {
    const mail = [...this.sent].reverse().find((entry) => entry.kind === kind && entry.email === email);
    if (!mail) throw new Error(`no ${kind} email captured for ${email}`);
    const url = new URL(mail.link);
    const token = url.searchParams.get(kind === 'verify' ? 'verify_token' : 'reset_token');
    if (!token) throw new Error(`email link missing token: ${mail.link}`);
    return token;
  }

  public count(kind: SentEmail['kind'], email: string): number {
    return this.sent.filter((entry) => entry.kind === kind && entry.email === email).length;
  }
}

const mailer = new FakeMailer();
const service = new AuthService({ mailer });

let counter = 0;
const uniqueEmail = (label: string): string => `${label}-${++counter}@example.com`;
const PASSWORD = 'Study1234';
const NEW_PASSWORD = 'Revision5678';

const signupUser = async (label: string) => {
  const email = uniqueEmail(label);
  const issued = await service.signup({ displayName: 'Test Student', email, password: PASSWORD, trackFocus: 'NEET_PG' });
  return { email, issued };
};

const expectHttpError = async (promise: Promise<unknown>, status: number): Promise<HttpError> => {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(status);
    return error as HttpError;
  }
  throw new Error(`expected rejection with status ${status}`);
};

describe('signup / login', () => {
  it('signs up unverified, sends a verification link, and returns a 15-minute access token', async () => {
    const { email, issued } = await signupUser('signup');
    expect(issued.session.user.email).toBe(email);
    expect(issued.session.user.emailVerified).toBe(false);
    expect(issued.session.user.role).toBe('student');
    expect(issued.refreshToken.length).toBeGreaterThanOrEqual(40);

    const payload = verifyToken(issued.session.token);
    expect(payload?.sub).toBe(issued.session.user.id);
    expect((payload?.exp ?? 0) - (payload?.iat ?? 0)).toBe(15 * 60);

    expect(mailer.count('verify', email)).toBe(1);
    const link = mailer.sent.find((entry) => entry.email === email)?.link ?? '';
    expect(link.startsWith('http://localhost:5173/?verify_token=')).toBe(true);
  });

  it('rejects duplicate signup with 409', async () => {
    const { email } = await signupUser('duplicate');
    await expectHttpError(
      service.signup({ displayName: 'Copy Cat', email, password: PASSWORD, trackFocus: 'NEET_PG' }),
      409,
    );
  });

  it('logs in unverified users (flag only) and hides which credential was wrong', async () => {
    const { email } = await signupUser('login');
    const issued = await service.login({ email, password: PASSWORD });
    expect(issued.session.user.emailVerified).toBe(false);

    const wrongPassword = await expectHttpError(service.login({ email, password: 'Wrong1234' }), 401);
    const unknownEmail = await expectHttpError(
      service.login({ email: uniqueEmail('ghost'), password: PASSWORD }),
      401,
    );
    expect(wrongPassword.message).toBe(unknownEmail.message);
  });

  it('locks the account after repeated failures', async () => {
    const { email } = await signupUser('lockout');
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await expectHttpError(service.login({ email, password: 'Wrong1234' }), 401);
    }
    await expectHttpError(service.login({ email, password: 'Wrong1234' }), 429);
    /* Even the correct password is refused while locked. */
    await expectHttpError(service.login({ email, password: PASSWORD }), 429);
  });
});

describe('access tokens', () => {
  it('verifies fresh tokens and rejects expired ones', async () => {
    const { issued } = await signupUser('expiry');
    const userId = issued.session.user.id;
    expect(verifyToken(issueToken(userId, { ttlSeconds: 60 }).token)?.sub).toBe(userId);
    expect(verifyToken(issueToken(userId, { ttlSeconds: -10 }).token)).toBeNull();
    await expectHttpError(service.authenticate(issueToken(userId, { ttlSeconds: -10 }).token), 401);
    await expect(service.authenticate(issued.session.token)).resolves.toMatchObject({ id: userId });
  });
});

describe('refresh rotation', () => {
  it('rotates on refresh and revokes the whole family on reuse', async () => {
    const { issued } = await signupUser('rotate');
    const rotated = await service.refresh(issued.refreshToken);
    expect(rotated.refreshToken).not.toBe(issued.refreshToken);
    expect(rotated.session.user.id).toBe(issued.session.user.id);

    /* Replaying the rotated-out token is theft: family dies, successor too. */
    await expectHttpError(service.refresh(issued.refreshToken), 401);
    await expectHttpError(service.refresh(rotated.refreshToken), 401);
  });

  it('rejects missing/unknown refresh tokens', async () => {
    await expectHttpError(service.refresh(undefined), 401);
    await expectHttpError(service.refresh('not-a-real-token'), 401);
  });

  it('logout revokes the presented session and is idempotent', async () => {
    const { issued } = await signupUser('logout');
    await expect(service.logout(issued.refreshToken)).resolves.toEqual({ ok: true });
    await expectHttpError(service.refresh(issued.refreshToken), 401);
    await expect(service.logout(issued.refreshToken)).resolves.toEqual({ ok: true });
    await expect(service.logout(undefined)).resolves.toEqual({ ok: true });
  });

  it('logout-all revokes every session and outstanding access tokens', async () => {
    const { email, issued } = await signupUser('logout-all');
    const secondDevice = await service.login({ email, password: PASSWORD });
    await service.logoutAll(issued.session.user.id);
    await expectHttpError(service.refresh(issued.refreshToken), 401);
    await expectHttpError(service.refresh(secondDevice.refreshToken), 401);
    await expectHttpError(service.authenticate(issued.session.token), 401);
    /* A fresh sign-in still works. */
    await expect(service.login({ email, password: PASSWORD })).resolves.toBeDefined();
  });
});

describe('email verification', () => {
  it('verifies once; the link cannot be replayed', async () => {
    const { email } = await signupUser('verify');
    const token = mailer.lastToken('verify', email);
    const result = await service.verifyEmail(token);
    expect(result).toMatchObject({ ok: true, emailVerified: true });
    expect(result.user.emailVerified).toBe(true);
    await expectHttpError(service.verifyEmail(token), 400);
  });

  it('resend invalidates the previous link and never enumerates accounts', async () => {
    const { email } = await signupUser('resend');
    const firstToken = mailer.lastToken('verify', email);
    await expect(service.resendVerification(email)).resolves.toEqual({ ok: true });
    const secondToken = mailer.lastToken('verify', email);
    expect(secondToken).not.toBe(firstToken);
    await expectHttpError(service.verifyEmail(firstToken), 400);
    await expect(service.verifyEmail(secondToken)).resolves.toMatchObject({ ok: true });

    /* Unknown and already-verified addresses: same answer, no email sent. */
    const before = mailer.count('verify', email);
    await expect(service.resendVerification(email)).resolves.toEqual({ ok: true });
    await expect(service.resendVerification(uniqueEmail('nobody'))).resolves.toEqual({ ok: true });
    expect(mailer.count('verify', email)).toBe(before);
  });
});

describe('password reset', () => {
  it('forgot-password never enumerates; reset revokes sessions and the old password', async () => {
    const { email, issued } = await signupUser('reset');
    await expect(service.forgotPassword(uniqueEmail('nobody'))).resolves.toEqual({ ok: true });
    await expect(service.forgotPassword(email)).resolves.toEqual({ ok: true });

    const token = mailer.lastToken('reset', email);
    await expect(service.resetPassword({ token, password: NEW_PASSWORD })).resolves.toEqual({ ok: true });

    await expectHttpError(service.refresh(issued.refreshToken), 401);
    await expectHttpError(service.authenticate(issued.session.token), 401);
    await expectHttpError(service.login({ email, password: PASSWORD }), 401);
    const relogin = await service.login({ email, password: NEW_PASSWORD });
    /* Proving inbox control marks the email verified. */
    expect(relogin.session.user.emailVerified).toBe(true);

    /* Single-use. */
    await expectHttpError(service.resetPassword({ token, password: PASSWORD }), 400);
  });
});

describe('change password', () => {
  it('requires the current password, then revokes everything', async () => {
    const { email, issued } = await signupUser('change');
    const userId = issued.session.user.id;
    await expectHttpError(
      service.changePassword(userId, { currentPassword: 'Wrong1234', newPassword: NEW_PASSWORD }),
      401,
    );
    await expect(
      service.changePassword(userId, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }),
    ).resolves.toEqual({ ok: true });

    await expectHttpError(service.refresh(issued.refreshToken), 401);
    await expectHttpError(service.authenticate(issued.session.token), 401);
    await expectHttpError(service.login({ email, password: PASSWORD }), 401);
    await expect(service.login({ email, password: NEW_PASSWORD })).resolves.toBeDefined();
  });
});

describe('google (unconfigured)', () => {
  it('reports disabled and refuses to start the flow', () => {
    expect(service.config()).toMatchObject({ googleEnabled: false, authConfigured: true, authReady: true });
    try {
      service.beginGoogle();
      throw new Error('expected beginGoogle to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(GoogleAuthError);
      expect((error as GoogleAuthError).safeCode).toBe('google_not_configured');
    }
  });
});

describe('mailer transports', () => {
  it('dev console transport accepts sends without a provider', async () => {
    const consoleMailer = createAuthMailer();
    await expect(
      consoleMailer.sendVerificationEmail('dev@example.com', 'http://localhost:5173/?verify_token=x'),
    ).resolves.toBeUndefined();
  });
});

describe('requireRole', () => {
  const run = (role: string | undefined, roles: Array<'student' | 'mentor' | 'admin'>) =>
    new Promise<unknown>((resolvePromise) => {
      const req = { user: role ? { role } : undefined } as never;
      requireRole(...roles)(req, {} as never, (error?: unknown) => resolvePromise(error ?? null));
    });

  it('allows matching roles, forbids others, and requires auth first', async () => {
    await expect(run('admin', ['admin'])).resolves.toBeNull();
    await expect(run('mentor', ['mentor', 'admin'])).resolves.toBeNull();
    const forbidden = (await run('student', ['admin'])) as HttpError;
    expect(forbidden.status).toBe(403);
    const unauthenticated = (await run(undefined, ['admin'])) as HttpError;
    expect(unauthenticated.status).toBe(401);
  });
});

describe('production environment guard', () => {
  const good: ProductionEnvInput = {
    NODE_ENV: 'production',
    AUTH_JWT_SECRET: 'a'.repeat(48),
    MONGODB_URI: 'mongodb+srv://cluster.example.net/obgyn',
    CORS_ORIGINS: 'https://conceptual-obgyn.vercel.app',
    APP_URL: 'https://conceptual-obgyn.vercel.app',
    AUTH_COOKIE_SAME_SITE: 'auto',
    AUTH_COOKIE_SECURE: 'auto',
  };

  it('accepts a correct production config and ignores non-production', () => {
    expect(validateProductionEnv(good)).toEqual([]);
    expect(validateProductionEnv({ ...good, NODE_ENV: 'development', AUTH_JWT_SECRET: 'dev-only-secret-x' })).toEqual([]);
    expect(
      validateProductionEnv({
        ...good,
        RESEND_API_KEY: 're_test',
        AUTH_EMAIL_FROM: 'Conceptual OBGYN <auth@example.com>',
        GOOGLE_CLIENT_ID: 'id',
        GOOGLE_CLIENT_SECRET: 'secret',
        GOOGLE_REDIRECT_URI: 'https://api.example.com/api/v1/auth/google/callback',
        AUTH_COOKIE_SAME_SITE: 'none',
        AUTH_COOKIE_SECURE: 'true',
      }),
    ).toEqual([]);
  });

  it('flags each production misconfiguration', () => {
    const cases: Array<[Partial<ProductionEnvInput>, string]> = [
      [{ AUTH_JWT_SECRET: 'dev-only-secret-change-me-before-deploying' }, 'AUTH_JWT_SECRET'],
      [{ AUTH_JWT_SECRET: 'short' }, 'AUTH_JWT_SECRET'],
      [{ MONGODB_URI: undefined }, 'MONGODB_URI'],
      [{ CORS_ORIGINS: '*' }, 'CORS_ORIGINS'],
      [{ CORS_ORIGINS: 'https://*.vercel.app' }, 'CORS_ORIGINS'],
      [{ APP_URL: 'http://conceptual-obgyn.vercel.app' }, 'APP_URL'],
      [{ RESEND_API_KEY: 're_test' }, 'RESEND_API_KEY'],
      [{ AUTH_EMAIL_FROM: 'auth@example.com' }, 'AUTH_EMAIL_FROM'],
      [{ GOOGLE_CLIENT_ID: 'id' }, 'GOOGLE_CLIENT_ID'],
      [{ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }, 'GOOGLE_REDIRECT_URI'],
      [{ AUTH_COOKIE_SAME_SITE: 'none', AUTH_COOKIE_SECURE: 'false' }, 'AUTH_COOKIE_SAME_SITE'],
    ];
    for (const [patch, needle] of cases) {
      const problems = validateProductionEnv({ ...good, ...patch });
      expect(problems.join('\n'), JSON.stringify(patch)).toContain(needle);
    }
  });

  it('auth repositories fail 503 in production without MongoDB instead of using files', () => {
    const mutableEnv = env as unknown as { isProduction: boolean };
    mutableEnv.isProduction = true;
    try {
      expect(() => getUsersRepository()).toThrowError(expect.objectContaining({ status: 503 }));
    } finally {
      mutableEnv.isProduction = false;
    }
  });

  it('refresh cookie resolves to None+Secure attributes when configured for production', () => {
    const mutableEnv = env as unknown as { authCookieSameSite: string; authCookieSecure: boolean };
    const original = { sameSite: mutableEnv.authCookieSameSite, secure: mutableEnv.authCookieSecure };
    mutableEnv.authCookieSameSite = 'None';
    mutableEnv.authCookieSecure = true;
    try {
      const cookie = refreshCookie('token-value');
      expect(cookie).toContain('obgyn_refresh=token-value');
      expect(cookie).toContain('Path=/api/v1/auth');
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=None');
      expect(cookie).toContain('Secure');
      expect(cookie).toContain(`Max-Age=${30 * 24 * 60 * 60}`);
    } finally {
      mutableEnv.authCookieSameSite = original.sameSite;
      mutableEnv.authCookieSecure = original.secure;
    }
  });
});

describe('HTTP surface', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise<void>((resolvePromise) => server.once('listening', resolvePromise));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()));
  });

  const cookieValue = (setCookie: string[], name: string): string => {
    const found = setCookie.find((entry) => entry.startsWith(`${name}=`));
    if (!found) throw new Error(`missing ${name} cookie in ${setCookie.join(' | ')}`);
    return found.split(';')[0] as string;
  };

  it('config, signup cookie, me, refresh rotation, logout, and no-store', async () => {
    const config = await fetch(`${baseUrl}/api/v1/auth/config`);
    expect(config.status).toBe(200);
    expect(config.headers.get('cache-control')).toBe('no-store');
    await expect(config.json()).resolves.toMatchObject({ success: true, data: { googleEnabled: false } });

    const email = uniqueEmail('http');
    const signup = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:5173' },
      body: JSON.stringify({ displayName: 'Http Student', email, password: PASSWORD, trackFocus: 'NEET_PG' }),
    });
    expect(signup.status).toBe(201);
    expect(signup.headers.get('cache-control')).toBe('no-store');
    /* Credentialed CORS reflects the exact allowlisted origin. */
    expect(signup.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    expect(signup.headers.get('access-control-allow-credentials')).toBe('true');

    const setCookie = signup.headers.getSetCookie();
    expect(setCookie.join(';')).toContain('HttpOnly');
    expect(setCookie.join(';')).toContain('Path=/api/v1/auth');
    expect(setCookie.join(';')).toContain('SameSite=Lax');
    const refreshCookieHeader = cookieValue(setCookie, 'obgyn_refresh');
    const signupBody = (await signup.json()) as { data: { token: string; user: { emailVerified: boolean } } };
    expect(signupBody.data.user.emailVerified).toBe(false);

    const me = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${signupBody.data.token}` },
    });
    expect(me.status).toBe(200);
    await expect(me.json()).resolves.toMatchObject({ data: { user: { email } } });

    const refresh = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: refreshCookieHeader },
    });
    expect(refresh.status).toBe(200);
    const rotatedCookie = cookieValue(refresh.headers.getSetCookie(), 'obgyn_refresh');
    expect(rotatedCookie).not.toBe(refreshCookieHeader);

    const logout = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Cookie: rotatedCookie },
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.getSetCookie().join(';')).toContain('Max-Age=0');

    const afterLogout = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: rotatedCookie },
    });
    expect(afterLogout.status).toBe(401);
  });

  it('google start is a clean 503 JSON envelope when unconfigured', async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/google`, { redirect: 'manual' });
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      success: false,
      error: { code: expect.any(String), message: expect.any(String) },
    });
  });

  it('rejects disallowed CORS origins', async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/config`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(response.status).toBe(403);
  });
});

/* Last: reloads server modules against a legacy-shaped users file. */
describe('legacy accounts', () => {
  it('treats a pre-verification file user as emailVerified and lets them log in', async () => {
    const legacyDir = `${testDir}-legacy`;
    await mkdir(legacyDir, { recursive: true });
    const digest = await hashPassword(PASSWORD);
    await writeFile(
      `${legacyDir}/users.json`,
      JSON.stringify([
        {
          id: 'legacy-user-1',
          email: 'legacy@example.com',
          displayName: 'Legacy Student',
          role: 'student',
          trackFocus: 'NEET_PG',
          passwordHash: digest.passwordHash,
          passwordSalt: digest.passwordSalt,
          createdAtISO: '2026-01-01T00:00:00.000Z',
        },
      ]),
      'utf8',
    );
    process.env.AUTH_FILE_STORE_PATH = `${legacyDir}/users.json`;
    process.env.AUTH_SESSION_FILE_STORE_PATH = `${legacyDir}/sessions.json`;
    process.env.AUTH_ACTION_TOKEN_FILE_STORE_PATH = `${legacyDir}/auth-tokens.json`;
    vi.resetModules();
    const { AuthService: FreshAuthService } = await import('../server/src/modules/auth/auth.service');
    const fresh = new FreshAuthService({ mailer: new FakeMailer() });
    const issued = await fresh.login({ email: 'legacy@example.com', password: PASSWORD });
    expect(issued.session.user.emailVerified).toBe(true);
  });
});
