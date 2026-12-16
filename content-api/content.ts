import { randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { trackIdSchema } from '../client/src/types/tracks';
import type { TrackId } from '../client/src/types/tracks';
import type { SaveOverrideRequest } from '../client/src/types/content';
import {
  ContentConflictError,
  ContentValidationError,
  clearModuleOverride,
  getContentIndex,
  getModuleOverride,
  writeModuleOverride,
  type ContentStore,
} from './content-core';
import { createDefaultContentStore } from './content-store-select';

/**
 * `/api/content` — read and save doctor edits.
 *
 * Same-origin only: the client never sends this through the Render base URL.
 * The write endpoint is intentionally open (approved decision); validation,
 * body caps, an Origin check and a best-effort rate limit are the floor, not a
 * gate. See docs/superpowers/specs/2026-12-14-module-inline-editing-design.md.
 */

export const MAX_BODY_BYTES = 700_000;
const WRITE_RATE_LIMIT = 30;
const WRITE_RATE_WINDOW_MS = 60_000;

export interface ContentRequestLike {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface ContentResponseLike {
  statusCode: number;
  setHeader(name: string, value: string | number): void;
  end(chunk?: string): void;
}

export interface ContentHandlerOptions {
  store: ContentStore;
  now?: () => number;
  requestId?: () => string;
  rateLimit?: { limit: number; windowMs: number };
}

interface RateLimiter {
  allow(key: string): boolean;
}

function createRateLimiter(limit: number, windowMs: number, now: () => number): RateLimiter {
  const hits = new Map<string, number[]>();
  const prune = (at: number): void => {
    /* A warm instance is long-lived; drop keys whose window has fully passed
       so rotating client keys cannot grow the map without bound. */
    for (const [key, times] of hits) {
      const recent = times.filter((hit) => at - hit < windowMs);
      if (recent.length === 0) hits.delete(key);
      else hits.set(key, recent);
    }
  };
  return {
    allow(key: string): boolean {
      const at = now();
      if (hits.size > 512) prune(at);
      const recent = (hits.get(key) ?? []).filter((hit) => at - hit < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(at);
      hits.set(key, recent);
      return true;
    },
  };
}

const single = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

const byteLength = (value: unknown): number => {
  if (typeof value === 'string') return new TextEncoder().encode(value).byteLength;
  try {
    return new TextEncoder().encode(JSON.stringify(value) ?? '').byteLength;
  } catch {
    return 0;
  }
};

function sendJson(res: ContentResponseLike, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

function sendData(res: ContentResponseLike, requestId: string, data: unknown): void {
  sendJson(res, 200, { success: true, requestId, data });
}

function sendError(
  res: ContentResponseLike,
  status: number,
  requestId: string,
  code: string,
  message: string,
  details?: Record<string, unknown>,
): void {
  sendJson(res, status, {
    success: false,
    requestId,
    error: { code, message, ...(details ? { details } : {}) },
  });
}

function parseBody(body: unknown): { ok: true; value: unknown } | { ok: false } {
  if (typeof body !== 'string') return { ok: true, value: body };
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return { ok: false };
  }
}

export function createContentHandler(
  options: ContentHandlerOptions,
): (req: ContentRequestLike, res: ContentResponseLike) => Promise<void> {
  const now = options.now ?? (() => Date.now());
  const nextRequestId = options.requestId ?? (() => randomUUID());
  const rateLimit = options.rateLimit ?? { limit: WRITE_RATE_LIMIT, windowMs: WRITE_RATE_WINDOW_MS };
  const limiter = createRateLimiter(rateLimit.limit, rateLimit.windowMs, now);

  return async function handle(req, res): Promise<void> {
    const requestId = nextRequestId();
    const headers = req.headers ?? {};
    res.setHeader('cache-control', 'no-store');

    /* Cross-site drive-by writes are rejected. `curl` sends no Origin, so this
       is a CSRF guard, not an access control. */
    const origin = single(headers.origin);
    if (origin) {
      const host = single(headers.host);
      let originHost: string | null = null;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = null;
      }
      if (!originHost || !host || originHost !== host) {
        sendError(res, 403, requestId, 'FORBIDDEN_ORIGIN', 'Cross-origin content writes are not allowed.');
        return;
      }
    }

    const method = (req.method ?? 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'POST' && method !== 'DELETE') {
      res.setHeader('allow', 'GET, POST, DELETE');
      sendError(res, 405, requestId, 'METHOD_NOT_ALLOWED', 'Use GET, POST or DELETE.');
      return;
    }

    const moduleId = single(req.query?.module);

    if (method === 'DELETE' && !moduleId) {
      sendError(res, 400, requestId, 'MODULE_REQUIRED', 'A module id is required.');
      return;
    }

    const trackOf = (value: unknown): TrackId | null => {
      const parsed = trackIdSchema.safeParse(value);
      return parsed.success ? parsed.data : null;
    };

    try {
      if (method === 'GET') {
        const track = trackOf(single(req.query?.track));
        if (!track) {
          sendError(res, 400, requestId, 'INVALID_TRACK', 'Choose either the UG or PG track.');
          return;
        }
        if (moduleId) {
          sendData(res, requestId, await getModuleOverride(options.store, track, moduleId));
        } else {
          sendData(res, requestId, await getContentIndex(options.store, track));
        }
        return;
      }

      if (method === 'DELETE') {
        const track = trackOf(single(req.query?.track));
        if (!track) {
          sendError(res, 400, requestId, 'INVALID_TRACK', 'Choose either the UG or PG track.');
          return;
        }
        const rawBaseVersion = single(req.query?.baseVersion);
        const baseVersion = rawBaseVersion === undefined ? undefined : Number(rawBaseVersion);
        if (baseVersion !== undefined && (!Number.isInteger(baseVersion) || baseVersion < 0)) {
          sendError(res, 400, requestId, 'INVALID_VERSION', 'The base version must be a non-negative integer.');
          return;
        }
        sendData(res, requestId, await clearModuleOverride(options.store, track, moduleId as string, baseVersion));
        return;
      }

      /* POST ------------------------------------------------------------- */
      const declaredLength = Number(single(headers['content-length']) ?? '');
      if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
        sendError(res, 413, requestId, 'PAYLOAD_TOO_LARGE', 'This edit is too large to save.');
        return;
      }

      /* Prefer the platform-set address. A client can send its own
         x-forwarded-for; the right-most entry is the one the trusted proxy
         appended, so taking the first entry would let a writer rotate keys. */
      const forwardedFor = single(headers['x-forwarded-for']);
      const forwardedParts = forwardedFor?.split(',') ?? [];
      const clientKey =
        single(headers['x-real-ip'])?.trim() ||
        forwardedParts[forwardedParts.length - 1]?.trim() ||
        'unknown';
      if (!limiter.allow(clientKey)) {
        sendError(res, 429, requestId, 'RATE_LIMITED', 'Too many saves. Wait a minute and try again.');
        return;
      }

      const parsedBody = parseBody(req.body);
      if (!parsedBody.ok || parsedBody.value === null || typeof parsedBody.value !== 'object') {
        sendError(res, 400, requestId, 'INVALID_BODY', 'The save request was not valid JSON.');
        return;
      }
      if (byteLength(parsedBody.value) > MAX_BODY_BYTES) {
        sendError(res, 413, requestId, 'PAYLOAD_TOO_LARGE', 'This edit is too large to save.');
        return;
      }

      const rawBodyTrack = (parsedBody.value as { track?: unknown }).track;
      const bodyTrack = trackOf(rawBodyTrack);
      const queryTrack = trackOf(single(req.query?.track));
      if (!bodyTrack && !queryTrack) {
        sendError(res, 400, requestId, 'INVALID_TRACK', 'Choose either the UG or PG track.');
        return;
      }
      if (rawBodyTrack !== undefined && !bodyTrack) {
        sendError(res, 400, requestId, 'INVALID_TRACK', 'Choose either the UG or PG track.');
        return;
      }
      if (bodyTrack && queryTrack && bodyTrack !== queryTrack) {
        sendError(res, 400, requestId, 'TRACK_MISMATCH', 'The query and body name different tracks.');
        return;
      }

      const result = await writeModuleOverride(
        options.store,
        parsedBody.value as SaveOverrideRequest,
      );
      sendData(res, requestId, result);
    } catch (error) {
      if (error instanceof ContentConflictError) {
        sendError(res, 409, requestId, 'CONTENT_VERSION_CONFLICT', error.message, {
          version: error.version,
          updatedAtISO: error.updatedAtISO,
        });
        return;
      }
      if (error instanceof ContentValidationError) {
        sendError(res, 422, requestId, 'CONTENT_VALIDATION_FAILED', error.message);
        return;
      }
      console.error('[api/content] unexpected failure', error);
      sendError(
        res,
        500,
        requestId,
        'INTERNAL_ERROR',
        'The content service is temporarily unavailable. Try again in a moment.',
      );
    }
  };
}

let sharedHandler: ReturnType<typeof createContentHandler> | null = null;

const handler = (): ReturnType<typeof createContentHandler> => {
  sharedHandler ??= createContentHandler({ store: createDefaultContentStore() });
  return sharedHandler;
};

export default async function contentEndpoint(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    await handler()(
      {
        method: req.method,
        query: req.query as Record<string, string | string[] | undefined>,
        headers: req.headers as Record<string, string | string[] | undefined>,
        body: req.body as unknown,
      },
      {
        get statusCode() {
          return res.statusCode;
        },
        set statusCode(value: number) {
          res.statusCode = value;
        },
        setHeader: (name, value) => {
          res.setHeader(name, value);
        },
        end: (chunk?: string) => {
          res.end(chunk);
        },
      },
    );
  } catch (error) {
    /* Storage configuration/import failures must still produce our JSON
       envelope rather than Vercel's generic FUNCTION_INVOCATION_FAILED. */
    console.error('[api/content] endpoint failed before handling', error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
    }
    res.end(
      JSON.stringify({
        success: false,
        requestId: 'api-error',
        error: {
          code: 'INTERNAL_ERROR',
          message: 'The content service is temporarily unavailable. Try again in a moment.',
        },
      }),
    );
  }
}
