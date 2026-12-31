import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  AUTH_REQUEST_TIMEOUT_MS,
  ApiError,
  RENDER_API_BASE_URL,
  apiRequest,
  deriveApiErrorKind,
  describeApiError,
  resolveApiBaseUrl,
} from './client';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('resolveApiBaseUrl (the .env.example footgun)', () => {
  it('ignores a relative value on a deployed host and uses Render', () => {
    expect(resolveApiBaseUrl('/api/v1', 'conceptual-obgyn.vercel.app')).toBe(RENDER_API_BASE_URL);
    expect(resolveApiBaseUrl(undefined, 'conceptual-obgyn.vercel.app')).toBe(RENDER_API_BASE_URL);
    expect(resolveApiBaseUrl('', 'example.com')).toBe(RENDER_API_BASE_URL);
  });

  it('keeps the relative proxy path on localhost', () => {
    expect(resolveApiBaseUrl('/api/v1', 'localhost')).toBe('/api/v1');
    expect(resolveApiBaseUrl(undefined, '127.0.0.1')).toBe('/api/v1');
  });

  it('lets an absolute URL win everywhere (staging / self-hosting)', () => {
    expect(resolveApiBaseUrl('https://api.example.com/api/v1/', 'conceptual-obgyn.vercel.app')).toBe(
      'https://api.example.com/api/v1',
    );
    expect(resolveApiBaseUrl('http://localhost:5000/api/v1', 'localhost')).toBe('http://localhost:5000/api/v1');
  });
});

describe('error kind mapping', () => {
  it('classifies the failures the sign-in banner must distinguish', () => {
    expect(deriveApiErrorKind(0, 'NETWORK_ERROR')).toBe('network');
    expect(deriveApiErrorKind(408, 'TIMEOUT')).toBe('timeout');
    expect(deriveApiErrorKind(503, 'AUTH_NOT_CONFIGURED')).toBe('auth_not_configured');
    expect(deriveApiErrorKind(401, 'UNAUTHORIZED')).toBe('unauthorized');
    expect(deriveApiErrorKind(400, 'VALIDATION_ERROR')).toBe('validation');
    expect(deriveApiErrorKind(409, 'CONFLICT')).toBe('conflict');
    expect(deriveApiErrorKind(429, 'RATE_LIMITED')).toBe('rate_limited');
    expect(deriveApiErrorKind(500, 'INTERNAL_ERROR')).toBe('server');
  });

  it('gives waking/deploying copy for network failures in production', () => {
    const error = new ApiError('Network request failed', { status: 0, code: 'NETWORK_ERROR' });
    const message = describeApiError(error, 'login', 'conceptual-obgyn.vercel.app');
    expect(message).toContain('waking up or deploying');
    expect(message).not.toContain('npm run dev');
  });

  it('tells local developers to start both servers', () => {
    const error = new ApiError('Network request failed', { status: 0, code: 'NETWORK_ERROR' });
    expect(describeApiError(error, 'login', 'localhost')).toContain('npm run dev');
    const timeout = new ApiError('too slow', { status: 408, code: 'TIMEOUT' });
    expect(describeApiError(timeout, 'login', 'localhost')).toContain('npm run dev');
    expect(describeApiError(timeout, 'login', 'app.example.com')).toContain('waking up from sleep');
  });

  it('surfaces the actionable server message for AUTH_NOT_CONFIGURED', () => {
    const error = new ApiError('Sign-in is not configured: set AUTH_JWT_SECRET and MONGODB_URI on the API.', {
      status: 503,
      code: 'AUTH_NOT_CONFIGURED',
    });
    expect(error.kind).toBe('auth_not_configured');
    expect(describeApiError(error, 'login', 'app.example.com')).toContain('AUTH_JWT_SECRET');
  });

  it('maps a login 401 to invalid credentials, other 401s to session expiry', () => {
    const error = new ApiError('Incorrect email or password.', { status: 401, code: 'UNAUTHORIZED' });
    expect(describeApiError(error, 'login', 'app.example.com')).toContain('Incorrect email or password');
    const expired = new ApiError('Your session has expired. Please sign in again.', {
      status: 401,
      code: 'UNAUTHORIZED',
    });
    expect(describeApiError(expired, 'auth', 'app.example.com')).toContain('session has expired');
  });

  it('keeps validation/conflict server messages verbatim', () => {
    const conflict = new ApiError('An account with this email already exists. Try signing in instead.', {
      status: 409,
      code: 'CONFLICT',
    });
    expect(describeApiError(conflict, 'signup', 'app.example.com')).toContain('already exists');
  });
});

describe('apiRequest failure normalisation', () => {
  const schema = z.object({ ok: z.boolean() });

  it('turns a fetch TypeError (CORS / server down) into a network ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    vi.stubGlobal('navigator', { onLine: true });
    await expect(apiRequest('/auth/login', schema, { method: 'POST' })).rejects.toMatchObject({
      kind: 'network',
      status: 0,
    });
  });

  it('parses the 503 AUTH_NOT_CONFIGURED envelope with field details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        headers: new Headers(),
        json: async () => ({
          success: false,
          requestId: 'req-1',
          error: {
            code: 'AUTH_NOT_CONFIGURED',
            message: 'Sign-in is not configured on the server yet.',
            details: [{ path: 'displayName', message: 'Enter your name.' }],
          },
        }),
      }),
    );
    const failure = await apiRequest('/auth/login', schema, { method: 'POST' }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiError);
    expect((failure as ApiError).kind).toBe('auth_not_configured');
    expect((failure as ApiError).fieldErrors).toEqual([{ path: 'displayName', message: 'Enter your name.' }]);
  });

  it('aborts with a timeout kind when the server never answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted', 'AbortError')),
            );
          }),
      ),
    );
    await expect(apiRequest('/auth/login', schema, { method: 'POST', timeoutMs: 10 })).rejects.toMatchObject({
      kind: 'timeout',
      code: 'TIMEOUT',
    });
  });

  it('auth budget is long enough for a Render cold start', () => {
    expect(AUTH_REQUEST_TIMEOUT_MS).toBeGreaterThanOrEqual(30_000);
  });
});
