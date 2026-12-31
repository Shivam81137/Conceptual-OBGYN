import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { env } from '../../config/env.js';

/**
 * Minimal HS256 JSON Web Token implementation on Node's built-in crypto, so the
 * auth layer needs no extra dependency. Tokens are `header.payload.signature`
 * (base64url). Verification is constant-time, pins the algorithm (no `alg:none`
 * or algorithm confusion), and checks issuer, audience and expiry.
 *
 * Access tokens are deliberately short-lived (15 minutes by default). The
 * `tv` claim carries the user's tokenVersion at issue time; password
 * reset/change and logout-everywhere bump that version, which revokes
 * outstanding access tokens immediately. Tokens without `tv` (issued by the
 * old 7-day scheme) are rejected, so deploying this forces one fresh sign-in
 * instead of honouring week-long tokens.
 */

const ISSUER = 'conceptual-obgyn-api';
const AUDIENCE = 'conceptual-obgyn-app';
/** Anything longer is not one of our tokens — reject before any work. */
const MAX_TOKEN_LENGTH = 1024;
/** Tolerated clock drift for `iat`. */
const CLOCK_SKEW_S = 60;

export interface TokenPayload {
  /** Subject — the user id. */
  sub: string;
  iss: string;
  aud: string;
  /** Unique token id. */
  jti: string;
  /** User tokenVersion at issue time (revocation epoch). */
  tv: number;
  /** Issued-at / expiry, seconds since epoch. */
  iat: number;
  exp: number;
}

const b64url = (input: Buffer | string): string => Buffer.from(input).toString('base64url');
const HEADER = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));

const sign = (data: string): string => createHmac('sha256', env.AUTH_JWT_SECRET).update(data).digest('base64url');

export interface IssueTokenOptions {
  /** User tokenVersion to embed. Defaults to 0 (new accounts). */
  tokenVersion?: number;
  /** Override lifetime in seconds (tests use this to mint expired tokens). */
  ttlSeconds?: number;
}

export const issueToken = (
  userId: string,
  options: IssueTokenOptions = {},
): { token: string; expiresAtISO: string } => {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + (options.ttlSeconds ?? env.AUTH_ACCESS_TOKEN_TTL_MINUTES * 60);
  const payload: TokenPayload = {
    sub: userId,
    iss: ISSUER,
    aud: AUDIENCE,
    jti: randomUUID(),
    tv: options.tokenVersion ?? 0,
    iat,
    exp,
  };
  const unsigned = `${HEADER}.${b64url(JSON.stringify(payload))}`;
  return { token: `${unsigned}.${sign(unsigned)}`, expiresAtISO: new Date(exp * 1000).toISOString() };
};

/** Access-token alias: `issueToken` is kept for existing call sites. */
export const issueAccessToken = issueToken;

/** Returns the payload for a valid, unexpired token; otherwise null. */
export const verifyToken = (token: string): TokenPayload | null => {
  if (token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts as [string, string, string];
  if (header !== HEADER) return null;

  const expected = Buffer.from(sign(`${header}.${body}`));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<TokenPayload>;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 64) return null;
    if (payload.iss !== ISSUER || payload.aud !== AUDIENCE) return null;
    if (typeof payload.tv !== 'number' || !Number.isInteger(payload.tv) || payload.tv < 0) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    if (typeof payload.iat !== 'number' || payload.iat > now + CLOCK_SKEW_S) return null;
    return payload as TokenPayload;
  } catch {
    return null;
  }
};

/* ---------------------------------------------------------- opaque tokens --- */

/**
 * Refresh and emailed action tokens are opaque: 32 random bytes, base64url.
 * Only the SHA-256 hash is ever persisted, so storage leaks are not usable.
 */
export const createOpaqueToken = (): string => randomBytes(32).toString('base64url');

export const hashOpaqueToken = (token: string): string => createHash('sha256').update(token).digest('hex');
