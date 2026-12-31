import { z } from 'zod';

/**
 * Production API origin (Render). The static Vercel build has no dev proxy, so a
 * relative `/api/v1` would be rewritten to index.html — call Render directly.
 * Local dev/preview keeps the relative path so Vite's proxy applies.
 */
export const RENDER_API_BASE_URL = 'https://conceptual-obgyn-api.onrender.com/api/v1';
const LOCAL_BASE_URL = '/api/v1';
const REQUEST_TIMEOUT_MS = 6500;

/**
 * Auth/history calls get a much longer budget: the Render free tier cold-starts
 * (30s+ is common after idle), and a 6.5s timeout turned a merely-sleeping API
 * into a scary "could not reach the server" banner on sign-in. Public content
 * APIs keep the snappy default — they have cached fallbacks.
 */
export const AUTH_REQUEST_TIMEOUT_MS = 30_000;

export const isLocalHostname = (hostname: string): boolean =>
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname === '0.0.0.0' ||
  hostname === '::1' ||
  hostname === '[::1]' ||
  hostname.endsWith('.local');

const currentHostname = (): string =>
  typeof window === 'undefined' ? 'localhost' : window.location.hostname;

/**
 * Resolves the API base URL. Rules, in order:
 *  - An absolute `VITE_API_BASE_URL` (https://…) always wins (staging/self-host).
 *  - A relative value (e.g. `/api/v1`, as copied from `.env.example`) is only
 *    honoured on localhost, where the Vite proxy forwards it. On a deployed
 *    host it is ignored in favour of the Render API — copying the example
 *    value into Vercel used to silently break every credentialed call.
 *  - Unset: relative on localhost, Render everywhere else.
 */
export const resolveApiBaseUrl = (configured: string | undefined, hostname: string): string => {
  const value = (configured ?? '').trim().replace(/\/$/, '');
  if (/^https?:\/\//i.test(value)) return value;
  if (isLocalHostname(hostname)) return value.length > 0 ? value : LOCAL_BASE_URL;
  return RENDER_API_BASE_URL;
};

export const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL, currentHostname());

/** Coarse failure category so UI copy never has to sniff status codes. */
export type ApiErrorKind =
  | 'network'
  | 'timeout'
  | 'offline'
  | 'auth_not_configured'
  | 'invalid_credentials'
  | 'unauthorized'
  | 'validation'
  | 'conflict'
  | 'rate_limited'
  | 'server'
  | 'schema'
  | 'unknown';

export interface ApiFieldError {
  path: string;
  message: string;
}

export const deriveApiErrorKind = (status: number, code: string): ApiErrorKind => {
  if (code === 'AUTH_NOT_CONFIGURED') return 'auth_not_configured';
  if (code === 'NETWORK_ERROR') return 'network';
  if (code === 'TIMEOUT') return 'timeout';
  if (code === 'OFFLINE') return 'offline';
  if (code === 'SCHEMA_MISMATCH') return 'schema';
  if (code === 'INVALID_CREDENTIALS') return 'invalid_credentials';
  if (status === 0) return 'network';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 400 || status === 422) return 'validation';
  if (status === 409) return 'conflict';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'server';
  return 'unknown';
};

export class ApiError extends Error {
  public readonly status: number;
  public readonly requestId: string | null;
  public readonly code: string;
  public readonly kind: ApiErrorKind;
  /** Server field-level validation details, when the API sent them. */
  public readonly fieldErrors: readonly ApiFieldError[];

  constructor(
    message: string,
    options: {
      status: number;
      requestId?: string | null;
      code?: string;
      kind?: ApiErrorKind;
      fieldErrors?: readonly ApiFieldError[];
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.requestId = options.requestId ?? null;
    this.code = options.code ?? 'API_ERROR';
    this.kind = options.kind ?? deriveApiErrorKind(options.status, this.code);
    this.fieldErrors = options.fieldErrors ?? [];
  }

  get isOfflineCulprit(): boolean {
    return this.status === 0 || this.status >= 500;
  }
}

export type ApiErrorContext = 'login' | 'signup' | 'auth' | 'generic';

/**
 * One place that turns any failure into honest, actionable copy. Distinguishes
 * "server unreachable/waking" from "server says no" from "you typed it wrong",
 * which the old single "Could not reach the server" banner conflated.
 */
export const describeApiError = (
  error: unknown,
  context: ApiErrorContext = 'generic',
  hostname: string = currentHostname(),
): string => {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  const local = isLocalHostname(hostname);
  const localHint = local
    ? ' Running locally? Start both servers from the repo root with `npm run dev` (client + API), then try again.'
    : '';
  switch (error.kind) {
    case 'offline':
      return 'You appear to be offline. Reconnect and try again — your study progress on this device is safe.';
    case 'network':
      return local
        ? `Could not reach the API server.${localHint}`
        : 'Could not reach the server. It may be waking up or deploying — wait a few seconds and try again. Your progress on this device is safe.';
    case 'timeout':
      return local
        ? `The API server took too long to respond.${localHint}`
        : 'The server is taking a long time to respond — it may be waking up from sleep. Give it a few seconds and try again.';
    case 'auth_not_configured':
      /* The API sends an actionable message for this; trust it over generic copy. */
      return error.message && !/^request failed/i.test(error.message)
        ? error.message
        : 'Sign-in is not configured on the server yet. Please try again later.';
    case 'invalid_credentials':
      return 'Incorrect email or password. Check both and try again.';
    case 'unauthorized':
      return context === 'login'
        ? 'Incorrect email or password. Check both and try again.'
        : error.message || 'Your session has expired. Please sign in again.';
    case 'validation':
    case 'conflict':
    case 'rate_limited':
      return error.message || 'Please check the details you entered and try again.';
    case 'server':
      return error.status === 503 && error.message && !/^request failed/i.test(error.message)
        ? error.message
        : 'The server hit a problem. Please try again in a moment.';
    case 'schema':
      return 'The server sent an unexpected response (it may be mid-deploy). Please try again in a moment.';
    default:
      return error.message || 'Something went wrong. Please try again.';
  }
};

const envelopeWithError = z.object({
  success: z.literal(false),
  requestId: z.string().optional(),
  error: z
    .object({
      code: z.string().optional(),
      message: z.string().optional(),
      details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    })
    .optional(),
});

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Defaults to GET; write requests may carry a JSON string or FormData body. */
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: BodyInit | null;
  headers?: Record<string, string>;
  /**
   * Cookie behaviour. Defaults to 'omit' so public APIs stay credential-free;
   * auth/history calls pass 'include' so the HttpOnly refresh cookie flows.
   */
  credentials?: RequestCredentials;
}

/**
 * Typed fetch wrapper: hard timeout, envelope unwrapping, zod validation of the
 * payload and a single normalised error type for the whole app.
 */
export async function apiRequest<TSchema extends z.ZodTypeAny>(
  path: string,
  schema: TSchema,
  options: RequestOptions = {},
): Promise<z.infer<TSchema>> {
  const { signal, timeoutMs = REQUEST_TIMEOUT_MS, method = 'GET', body = null, headers, credentials = 'omit' } = options;
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort('timeout'), timeoutMs);

  const relayAbort = (): void => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', relayAbort, { once: true });
  }

  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

  try {
    /* FormData must keep the browser-generated multipart boundary — never set Content-Type for it. */
    const response = await fetch(url, {
      method,
      body,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      credentials,
      mode: 'cors',
    });

    const requestId = response.headers.get('x-request-id');

    if (!response.ok) {
      let detail = `Request failed with status ${response.status}`;
      let code = 'HTTP_ERROR';
      let fieldErrors: ApiFieldError[] = [];
      try {
        const parsed = envelopeWithError.safeParse(await response.json());
        if (parsed.success) {
          detail = parsed.data.error?.message ?? detail;
          code = parsed.data.error?.code ?? code;
          fieldErrors = parsed.data.error?.details ?? [];
        }
      } catch {
        /* body was not JSON — keep the status-derived message */
      }
      throw new ApiError(detail, { status: response.status, requestId, code, fieldErrors });
    }

    const payload: unknown = await response.json();
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiError('The revision service returned an unexpected payload shape.', {
        status: response.status,
        requestId,
        code: 'SCHEMA_MISMATCH',
      });
    }

    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError' && !signal?.aborted) {
      throw new ApiError('The revision service took too long to respond.', { status: 408, code: 'TIMEOUT' });
    }
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    throw new ApiError(
      offline ? 'You are offline — serving cached vault.' : 'Network request to the revision service failed.',
      { status: 0, code: offline ? 'OFFLINE' : 'NETWORK_ERROR' },
    );
  } finally {
    globalThis.clearTimeout(timeout);
    signal?.removeEventListener('abort', relayAbort);
  }
}
