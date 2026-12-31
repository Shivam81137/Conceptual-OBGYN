import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/*
 * Google + Resend are configured here (before server modules load) but every
 * outbound call is stubbed: token exchange, userinfo and Resend never touch
 * the network. The code under test echoes the authorization `code` back as
 * the access token so userinfo can branch per scenario.
 */
vi.hoisted(() => {
  const dir = `/tmp/conceptual-obgyn-auth-google-test-${process.pid}-${Math.floor(Math.random() * 1e9)}`;
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'silent';
  process.env.AUTH_JWT_SECRET = 'test-only-secret-that-is-at-least-32-chars-long';
  process.env.APP_URL = 'http://localhost:5173';
  process.env.CORS_ORIGINS = 'http://localhost:5173';
  process.env.AUTH_FILE_STORE_PATH = `${dir}/users.json`;
  process.env.AUTH_SESSION_FILE_STORE_PATH = `${dir}/sessions.json`;
  process.env.AUTH_ACTION_TOKEN_FILE_STORE_PATH = `${dir}/auth-tokens.json`;
  process.env.GOOGLE_CLIENT_ID = 'test-google-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'test-google-client-secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/v1/auth/google/callback';
  process.env.RESEND_API_KEY = 're_test_key';
  process.env.AUTH_EMAIL_FROM = 'Conceptual OBGYN <auth@example.com>';
  delete process.env.MONGODB_URI;
});

import type { AddressInfo, Server } from 'node:net';
import { createApp } from '../server/src/app';
import { GoogleAuthError } from '../server/src/modules/auth/auth.google';
import { createAuthMailer, type AuthMailer } from '../server/src/modules/auth/auth.mailer';
import { AuthService } from '../server/src/modules/auth/auth.service';

const realFetch = globalThis.fetch;

interface CapturedRequest {
  url: string;
  init: RequestInit | undefined;
}
const captured: CapturedRequest[] = [];

const PROFILES: Record<string, Record<string, unknown>> = {
  'new-user': {
    sub: 'google-sub-new',
    email: 'new.google@example.com',
    email_verified: true,
    name: 'New Google Student',
  },
  'link-user': {
    sub: 'google-sub-link',
    email: 'link.me@example.com',
    email_verified: true,
    name: 'Link Me',
  },
  'unverified-user': {
    sub: 'google-sub-unverified',
    email: 'unverified.google@example.com',
    email_verified: false,
    name: 'Unverified',
  },
  'no-name-user': {
    sub: 'google-sub-noname',
    email: 'quiet.student@example.com',
    email_verified: true,
  },
};

const stubFetch = (): void => {
  captured.length = 0;
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    captured.push({ url, init });
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      const body = new URLSearchParams(String(init?.body ?? ''));
      /* PKCE + client credentials must be presented to Google. */
      expect(body.get('grant_type')).toBe('authorization_code');
      expect(body.get('client_id')).toBe('test-google-client-id');
      expect(body.get('redirect_uri')).toBe('http://localhost:5000/api/v1/auth/google/callback');
      expect((body.get('code_verifier') ?? '').length).toBeGreaterThanOrEqual(43);
      return Response.json({ access_token: body.get('code'), token_type: 'Bearer', expires_in: 3600 });
    }
    if (url.startsWith('https://openidconnect.googleapis.com/v1/userinfo')) {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const code = (headers.Authorization ?? '').replace('Bearer ', '');
      const profile = PROFILES[code];
      if (!profile) return new Response('unknown code', { status: 401 });
      return Response.json(profile);
    }
    if (url.startsWith('https://api.resend.com/emails')) {
      return Response.json({ id: 'email_test_1' });
    }
    /* Anything else is our own test HTTP server. */
    return realFetch(input as never, init);
  });
};

class NullMailer implements AuthMailer {
  public async sendVerificationEmail(): Promise<void> {}
  public async sendPasswordResetEmail(): Promise<void> {}
}

const service = new AuthService({ mailer: new NullMailer() });

const runGoogleFlow = async (code: string) => {
  const flow = service.beginGoogle();
  const state = new URL(flow.url).searchParams.get('state') ?? undefined;
  return service.googleCallback(code, state, flow.stateCookieValue);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('google oauth flow', () => {
  it('builds a PKCE authorization URL and reports enabled', () => {
    expect(service.config()).toMatchObject({ googleEnabled: true, authConfigured: true, authReady: true });
    const flow = service.beginGoogle();
    const url = new URL(flow.url);
    expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe('test-google-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:5000/api/v1/auth/google/callback');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toContain('email');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect((url.searchParams.get('code_challenge') ?? '').length).toBeGreaterThanOrEqual(43);
    expect(url.searchParams.get('state')).toBeTruthy();
  });

  it('creates a verified password-less account for a new Google user', async () => {
    stubFetch();
    const issued = await runGoogleFlow('new-user');
    expect(issued.session.user).toMatchObject({
      email: 'new.google@example.com',
      displayName: 'New Google Student',
      emailVerified: true,
      trackFocus: 'NEET_PG',
      role: 'student',
    });
    /* Refresh works; password login does not (no password set). */
    await expect(service.refresh(issued.refreshToken)).resolves.toBeDefined();
    await expect(
      service.login({ email: 'new.google@example.com', password: 'Study1234' }),
    ).rejects.toMatchObject({ status: 401 });

    /* Signing in again resolves to the same account via googleId. */
    const again = await runGoogleFlow('new-user');
    expect(again.session.user.id).toBe(issued.session.user.id);
  });

  it('falls back to the email prefix when Google sends no name', async () => {
    stubFetch();
    const issued = await runGoogleFlow('no-name-user');
    expect(issued.session.user.displayName).toBe('quiet.student');
  });

  it('links Google to an existing password account with the same verified email', async () => {
    stubFetch();
    const signedUp = await service.signup({
      displayName: 'Link Me',
      email: 'link.me@example.com',
      password: 'Study1234',
      trackFocus: 'NEET_UG',
    });
    expect(signedUp.session.user.emailVerified).toBe(false);

    const issued = await runGoogleFlow('link-user');
    expect(issued.session.user.id).toBe(signedUp.session.user.id);
    expect(issued.session.user.emailVerified).toBe(true);
    expect(issued.session.user.trackFocus).toBe('NEET_UG');

    /* Password login still works after linking. */
    await expect(service.login({ email: 'link.me@example.com', password: 'Study1234' })).resolves.toBeDefined();
  });

  it('rejects unverified Google emails and state mismatches', async () => {
    stubFetch();
    await expect(runGoogleFlow('unverified-user')).rejects.toMatchObject({
      safeCode: 'google_email_unverified',
    } satisfies Partial<GoogleAuthError>);

    const flow = service.beginGoogle();
    await expect(service.googleCallback('new-user', 'tampered-state', flow.stateCookieValue)).rejects.toMatchObject({
      safeCode: 'google_state_mismatch',
    });
    await expect(service.googleCallback('new-user', 'whatever', undefined)).rejects.toMatchObject({
      safeCode: 'google_state_mismatch',
    });
    await expect(service.googleCallback('new-user', 'whatever', 'forged.cookie')).rejects.toMatchObject({
      safeCode: 'google_state_mismatch',
    });
  });
});

describe('resend mailer', () => {
  it('posts to the Resend API with from/to/subject/link', async () => {
    stubFetch();
    const mailer = createAuthMailer();
    await mailer.sendPasswordResetEmail('student@example.com', 'http://localhost:5173/?reset_token=abc123');
    const request = captured.find((entry) => entry.url.startsWith('https://api.resend.com/emails'));
    expect(request).toBeDefined();
    const headers = (request?.init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer re_test_key');
    const body = JSON.parse(String(request?.init?.body)) as Record<string, unknown>;
    expect(body.from).toBe('Conceptual OBGYN <auth@example.com>');
    expect(body.to).toEqual(['student@example.com']);
    expect(String(body.subject)).toContain('Reset');
    expect(String(body.text)).toContain('reset_token=abc123');
  });
});

describe('google HTTP redirects', () => {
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

  it('start 302s to Google with a Lax state cookie; callback lands on APP_URL with refresh cookie', async () => {
    stubFetch();
    const start = await realFetch(`${baseUrl}/api/v1/auth/google`, { redirect: 'manual' });
    expect(start.status).toBe(302);
    const location = start.headers.get('location') ?? '';
    expect(location.startsWith('https://accounts.google.com/o/oauth2/v2/auth?')).toBe(true);
    const state = new URL(location).searchParams.get('state') ?? '';
    const stateCookie = start.headers
      .getSetCookie()
      .find((entry) => entry.startsWith('obgyn_refresh_oauth='));
    expect(stateCookie).toBeDefined();
    expect(stateCookie).toContain('HttpOnly');
    expect(stateCookie).toContain('SameSite=Lax');
    expect(stateCookie).toContain('Path=/api/v1/auth');

    const callback = await realFetch(
      `${baseUrl}/api/v1/auth/google/callback?code=new-user&state=${encodeURIComponent(state)}`,
      { redirect: 'manual', headers: { Cookie: (stateCookie as string).split(';')[0] as string } },
    );
    expect(callback.status).toBe(302);
    expect(callback.headers.get('location')).toBe('http://localhost:5173/?auth=google');
    const refreshCookie = callback.headers
      .getSetCookie()
      .find((entry) => entry.startsWith('obgyn_refresh=') && !entry.startsWith('obgyn_refresh_oauth='));
    expect(refreshCookie).toContain('HttpOnly');

    /* The cookie alone mints an access session (client boot flow). */
    const refresh = await realFetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: (refreshCookie as string).split(';')[0] as string },
    });
    expect(refresh.status).toBe(200);
    await expect(refresh.json()).resolves.toMatchObject({
      data: { user: { email: 'new.google@example.com', emailVerified: true } },
    });
  });

  it('callback failure redirects with a safe error code only', async () => {
    stubFetch();
    const denied = await realFetch(`${baseUrl}/api/v1/auth/google/callback?error=access_denied`, {
      redirect: 'manual',
    });
    expect(denied.status).toBe(302);
    expect(denied.headers.get('location')).toBe('http://localhost:5173/?auth_error=google_denied');

    const mismatched = await realFetch(`${baseUrl}/api/v1/auth/google/callback?code=new-user&state=nope`, {
      redirect: 'manual',
    });
    expect(mismatched.headers.get('location')).toBe('http://localhost:5173/?auth_error=google_state_mismatch');
  });
});
