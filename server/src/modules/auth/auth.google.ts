import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';

/**
 * Google OAuth 2.0 authorization-code flow with PKCE (S256) and a signed,
 * short-lived HttpOnly state cookie. The cookie carries the `state` value and
 * the PKCE verifier, HMAC-signed with the auth secret so it cannot be forged
 * or swapped by another site; the callback compares state in constant time.
 *
 * Token exchange + userinfo go through an injectable client whose default
 * implementation uses globalThis.fetch at call time, so tests stub fetch and
 * never touch the network.
 */

export interface GoogleProfile {
  /** Google `sub` claim — the stable account identifier. */
  googleId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

export interface GoogleOAuthClient {
  exchangeCode(code: string, codeVerifier: string): Promise<{ accessToken: string }>;
  fetchUserInfo(accessToken: string): Promise<GoogleProfile>;
}

/** Safe, client-visible failure codes for `APP_URL/?auth_error=<code>`. */
export type GoogleAuthErrorCode =
  | 'google_not_configured'
  | 'google_state_mismatch'
  | 'google_email_unverified'
  | 'google_account_conflict'
  | 'google_denied'
  | 'google_failed';

export class GoogleAuthError extends Error {
  public constructor(public readonly safeCode: GoogleAuthErrorCode) {
    super(safeCode);
    this.name = 'GoogleAuthError';
  }
}

export const isGoogleEnabled = (): boolean => env.googleEnabled;

export interface GoogleFlowStart {
  /** URL to 302 the browser to. */
  url: string;
  /** Signed cookie value to set alongside the redirect. */
  stateCookieValue: string;
}

const signStatePayload = (payload: string): string =>
  createHmac('sha256', env.AUTH_JWT_SECRET).update(`oauth-state.${payload}`).digest('base64url');

export const beginGoogleFlow = (): GoogleFlowStart => {
  if (!isGoogleEnabled()) throw new GoogleAuthError('google_not_configured');
  const state = randomBytes(32).toString('base64url');
  const codeVerifier = randomBytes(32).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');

  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID as string,
    redirect_uri: env.GOOGLE_REDIRECT_URI as string,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });

  const payload = Buffer.from(JSON.stringify({ state, codeVerifier }), 'utf8').toString('base64url');
  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    stateCookieValue: `${payload}.${signStatePayload(payload)}`,
  };
};

/**
 * Verifies the state cookie signature and that the callback `state` matches
 * the one issued at flow start. Returns the PKCE verifier, or null.
 */
export const verifyGoogleStateCookie = (
  cookieValue: string | undefined,
  callbackState: string | undefined,
): { codeVerifier: string } | null => {
  if (!cookieValue || !callbackState) return null;
  const dot = cookieValue.lastIndexOf('.');
  if (dot <= 0) return null;
  const payload = cookieValue.slice(0, dot);
  const signature = Buffer.from(cookieValue.slice(dot + 1));
  const expected = Buffer.from(signStatePayload(payload));
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      state?: unknown;
      codeVerifier?: unknown;
    };
    if (typeof parsed.state !== 'string' || typeof parsed.codeVerifier !== 'string') return null;
    const given = Buffer.from(callbackState);
    const issued = Buffer.from(parsed.state);
    if (given.length !== issued.length || !timingSafeEqual(given, issued)) return null;
    return { codeVerifier: parsed.codeVerifier };
  } catch {
    return null;
  }
};

/* --------------------------------------------------------- default client --- */

const fetchJson = async (url: string, init: RequestInit): Promise<Record<string, unknown>> => {
  const response = await globalThis.fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new GoogleAuthError('google_failed');
  const body: unknown = await response.json().catch(() => null);
  if (typeof body !== 'object' || body === null) throw new GoogleAuthError('google_failed');
  return body as Record<string, unknown>;
};

export const defaultGoogleOAuthClient: GoogleOAuthClient = {
  async exchangeCode(code, codeVerifier) {
    const body = await fetchJson('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID as string,
        client_secret: env.GOOGLE_CLIENT_SECRET as string,
        redirect_uri: env.GOOGLE_REDIRECT_URI as string,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }).toString(),
    });
    if (typeof body.access_token !== 'string' || body.access_token.length === 0) {
      throw new GoogleAuthError('google_failed');
    }
    return { accessToken: body.access_token };
  },

  async fetchUserInfo(accessToken) {
    const body = await fetchJson('https://openidconnect.googleapis.com/v1/userinfo', {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (typeof body.sub !== 'string' || typeof body.email !== 'string') {
      throw new GoogleAuthError('google_failed');
    }
    return {
      googleId: body.sub,
      email: body.email.trim().toLowerCase(),
      /* userinfo returns a boolean; accept the string form defensively. */
      emailVerified: body.email_verified === true || body.email_verified === 'true',
      name: typeof body.name === 'string' && body.name.trim().length > 0 ? body.name.trim() : null,
    };
  },
};
