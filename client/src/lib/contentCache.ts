import type { z } from 'zod';
import { contentIndexSchema, moduleOverrideResponseSchema } from '@/types/content';
import type { ContentIndex, ModuleOverrideResponse } from '@/types/content';
import type { TrackId } from '@/types/tracks';

/**
 * Offline cache for saved content overrides.
 *
 * Curated content always ships in the bundle, so a cache miss is never fatal:
 * the reader simply sees the original text until the next successful fetch.
 * Every storage call is best-effort and never throws into React.
 */

export interface ContentStorage extends Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  /** Present on real Storage; optional so tests and shims stay small. */
  readonly length?: number;
  key?(index: number): string | null;
}

const INDEX_PREFIX = 'obgyn-content-index:';
const MODULE_PREFIX = 'obgyn-content-module:';
const CONTENT_PREFIX = 'obgyn-content-';

const indexKey = (track: TrackId): string => `${INDEX_PREFIX}${track}`;
const moduleKey = (track: TrackId, moduleId: string): string => `${MODULE_PREFIX}${track}:${moduleId}`;

function resolveStorage(storage?: ContentStorage): ContentStorage | null {
  if (storage) return storage;
  try {
    return typeof globalThis.localStorage === 'undefined'
      ? null
      : (globalThis.localStorage as unknown as ContentStorage);
  } catch {
    // Accessing localStorage throws in some privacy modes.
    return null;
  }
}

function readValidated<T>(storage: ContentStorage | null, key: string, schema: z.ZodType<T>): T | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = schema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function writeValue(storage: ContentStorage | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage disabled — the next fetch refills the cache.
  }
}

export function readIndexCache(track: TrackId, storage?: ContentStorage): ContentIndex | null {
  return readValidated(resolveStorage(storage), indexKey(track), contentIndexSchema);
}

export function writeIndexCache(track: TrackId, index: ContentIndex, storage?: ContentStorage): void {
  writeValue(resolveStorage(storage), indexKey(track), index);
}

export function readModuleCache(
  track: TrackId,
  moduleId: string,
  storage?: ContentStorage,
): ModuleOverrideResponse | null {
  return readValidated(resolveStorage(storage), moduleKey(track, moduleId), moduleOverrideResponseSchema);
}

export function writeModuleCache(
  track: TrackId,
  moduleId: string,
  response: ModuleOverrideResponse,
  storage?: ContentStorage,
): void {
  writeValue(resolveStorage(storage), moduleKey(track, moduleId), response);
}

/** Removes every cached content payload and draft; other keys are untouched. */
export function clearContentCache(storage?: ContentStorage): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    if (typeof store.key !== 'function' || typeof store.length !== 'number') return;
    const keys: string[] = [];
    for (let position = 0; position < store.length; position += 1) {
      const key = store.key(position);
      if (key) keys.push(key);
    }
    for (const key of keys) {
      if (!key.startsWith(CONTENT_PREFIX)) continue;
      try {
        store.removeItem(key);
      } catch {
        // Ignore a single unremovable entry.
      }
    }
  } catch {
    // Enumeration is unavailable — leave the cache alone.
  }
}
