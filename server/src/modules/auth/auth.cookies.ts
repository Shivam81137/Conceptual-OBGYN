import { env } from '../../config/env.js';

/**
 * Cookie helpers (no cookie-parser dependency). The refresh cookie is scoped
 * to `<API_PREFIX>/auth` so the browser only sends it to auth endpoints, never
 * to the content/AI APIs. SameSite/Secure resolve from env: Lax + insecure for
 * local development, None + Secure in production where the Vercel client and
 * Render API are cross-site.
 */

export const authCookiePath = (): string => `${env.API_PREFIX}/auth`;

export const refreshCookieName = (): string => env.AUTH_COOKIE_NAME;

/** Short-lived cookie carrying the Google OAuth state + PKCE verifier. */
export const oauthStateCookieName = (): string => `${env.AUTH_COOKIE_NAME}_oauth`;

export const parseCookies = (header: string | undefined): Record<string, string> => {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const rawValue = part.slice(eq + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }
  return cookies;
};

interface CookieOptions {
  maxAgeSeconds: number;
  path: string;
  sameSite: 'Lax' | 'None' | 'Strict';
  secure: boolean;
}

const serializeCookie = (name: string, value: string, options: CookieOptions): string => {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${options.path}`,
    `Max-Age=${Math.max(0, Math.floor(options.maxAgeSeconds))}`,
    'HttpOnly',
    `SameSite=${options.sameSite}`,
  ];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
};

/** Set-Cookie value issuing/rotating the refresh token. */
export const refreshCookie = (token: string): string =>
  serializeCookie(refreshCookieName(), token, {
    maxAgeSeconds: env.AUTH_REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
    path: authCookiePath(),
    sameSite: env.authCookieSameSite,
    secure: env.authCookieSecure,
  });

/** Set-Cookie value clearing the refresh token (same attributes, Max-Age=0). */
export const clearRefreshCookie = (): string =>
  serializeCookie(refreshCookieName(), '', {
    maxAgeSeconds: 0,
    path: authCookiePath(),
    sameSite: env.authCookieSameSite,
    secure: env.authCookieSecure,
  });

/**
 * OAuth state cookie. SameSite=Lax (not the refresh cookie's None): the Google
 * callback is a top-level GET navigation, which Lax cookies are sent on, and
 * Lax additionally blocks cross-site POSTs from riding the flow.
 */
export const oauthStateCookie = (value: string): string =>
  serializeCookie(oauthStateCookieName(), value, {
    maxAgeSeconds: 10 * 60,
    path: authCookiePath(),
    sameSite: 'Lax',
    secure: env.authCookieSecure,
  });

export const clearOauthStateCookie = (): string =>
  serializeCookie(oauthStateCookieName(), '', {
    maxAgeSeconds: 0,
    path: authCookiePath(),
    sameSite: 'Lax',
    secure: env.authCookieSecure,
  });
