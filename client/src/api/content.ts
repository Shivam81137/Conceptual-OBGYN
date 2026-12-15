import { z } from 'zod';
import { ApiError } from '@/api/client';
import {
  contentIndexSchema,
  moduleOverrideResponseSchema,
  saveOverrideResultSchema,
} from '@/types/content';
import type {
  ContentIndex,
  ModuleOverrideResponse,
  SaveOverrideRequest,
  SaveOverrideResult,
} from '@/types/content';
import { apiEnvelopeSchema } from '@/types/tracks';
import type { TrackId } from '@/types/tracks';

/**
 * Content override API — deliberately same-origin.
 *
 * Every other client call targets `API_BASE_URL` (Render). Content lives on the
 * Vercel deployment itself, at `/api/content`, so this module talks to the
 * current origin and never touches the Render base URL.
 */

const CONTENT_ENDPOINT = '/api/content';
const REQUEST_TIMEOUT_MS = 12_000;

const errorEnvelopeSchema = z.object({
  success: z.literal(false),
  requestId: z.string().optional(),
  error: z.object({ code: z.string().optional(), message: z.string().optional() }).optional(),
});

interface ContentRequestInit {
  method?: 'GET' | 'POST' | 'DELETE';
  body?: string;
  signal?: AbortSignal;
}

async function contentRequest<TSchema extends z.ZodTypeAny>(
  url: string,
  schema: TSchema,
  init: ContentRequestInit = {},
): Promise<z.infer<TSchema>> {
  const { signal, method = 'GET', body } = init;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort('timeout'), REQUEST_TIMEOUT_MS);

  const relayAbort = (): void => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) controller.abort(signal.reason);
    else signal.addEventListener('abort', relayAbort, { once: true });
  }

  try {
    const response = await fetch(url, {
      method,
      body,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      credentials: 'omit',
      cache: 'no-store',
    });

    if (!response.ok) {
      let message = `Content request failed with status ${response.status}`;
      let code = 'HTTP_ERROR';
      let requestId: string | null = null;
      try {
        const parsed = errorEnvelopeSchema.safeParse(await response.json());
        if (parsed.success) {
          message = parsed.data.error?.message ?? message;
          code = parsed.data.error?.code ?? code;
          requestId = parsed.data.requestId ?? null;
        }
      } catch {
        // Non-JSON error body — keep the status-derived message.
      }
      throw new ApiError(message, { status: response.status, requestId, code });
    }

    const payload: unknown = await response.json();
    const parsed = apiEnvelopeSchema(schema).safeParse(payload);
    if (!parsed.success) {
      throw new ApiError('The content service returned an unexpected payload shape.', {
        status: response.status,
        code: 'SCHEMA_MISMATCH',
      });
    }
    return parsed.data.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      // A caller-driven abort belongs to the caller (React Query cancels).
      if (signal?.aborted) throw error;
      throw new ApiError('The content service took too long to respond.', {
        status: 408,
        code: 'TIMEOUT',
      });
    }
    throw new ApiError('Network request to the content service failed.', {
      status: 0,
      code: 'NETWORK_ERROR',
    });
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', relayAbort);
  }
}

const moduleUrl = (track: TrackId, moduleId: string): string =>
  `${CONTENT_ENDPOINT}?track=${encodeURIComponent(track)}&module=${encodeURIComponent(moduleId)}`;

export async function fetchContentIndex(track: TrackId, signal?: AbortSignal): Promise<ContentIndex> {
  return contentRequest(`${CONTENT_ENDPOINT}?track=${encodeURIComponent(track)}`, contentIndexSchema, {
    signal,
  });
}

export async function fetchModuleOverride(
  track: TrackId,
  moduleId: string,
  signal?: AbortSignal,
): Promise<ModuleOverrideResponse> {
  return contentRequest(moduleUrl(track, moduleId), moduleOverrideResponseSchema, { signal });
}

export async function saveModuleOverride(
  request: SaveOverrideRequest,
  signal?: AbortSignal,
): Promise<SaveOverrideResult> {
  return contentRequest(CONTENT_ENDPOINT, saveOverrideResultSchema, {
    method: 'POST',
    body: JSON.stringify(request),
    signal,
  });
}

export async function revertModuleOverride(
  track: TrackId,
  moduleId: string,
  baseVersion: number,
  signal?: AbortSignal,
): Promise<SaveOverrideResult> {
  const url = `${moduleUrl(track, moduleId)}&baseVersion=${encodeURIComponent(String(baseVersion))}`;
  return contentRequest<typeof saveOverrideResultSchema>(url, saveOverrideResultSchema, {
    method: 'DELETE',
    signal,
  });
}
