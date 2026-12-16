import { z } from 'zod';
import {
  contentIndexEntrySchema,
  storedModuleOverrideSchema,
  type ContentIndexEntry,
  type StoredModuleOverride,
  type TrackContentDoc,
} from '../client/src/types/content';
import type { TrackId } from '../client/src/types/tracks';
import {
  ContentStoreConflictError,
  ContentValidationError,
  emptyTrackDoc,
  type ContentIndexSnapshot,
  type ContentModuleSnapshot,
  type ContentStore,
} from './content-core';

/**
 * Hosted JSON store used when the deployment has no Vercel Blob credentials.
 *
 * MantleDB keeps a namespace indefinitely, needs no signup, and exposes plain
 * JSON over HTTP. One small `meta` entry holds the version and directory
 * projection; each module body lives in its own `m/<id>` entry so a large edit
 * never forces the whole track into one capped record.
 *
 * The namespace is deliberately unclaimed: the save endpoint is already open
 * by product decision, so a write key in this public repository would add no
 * real protection. The random namespace keeps the data out of casual search.
 */

const DEFAULT_NAMESPACE = 'conceptual-obgyn-content-7f3a9c2e';
const API_ROOT = 'https://mantledb.sh/v2';

export interface MantleEntry {
  value: unknown;
  etag: string | null;
}

export interface MantleClient {
  get(path: string): Promise<MantleEntry | null>;
  set(path: string, value: unknown): Promise<void>;
  remove(path: string): Promise<void>;
}

export interface MantleStoreOptions {
  namespace?: string;
  client?: MantleClient;
}

export class MantleRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'MantleRequestError';
    this.status = status;
  }
}

const metaSchema = z
  .object({
    version: z.number().int().nonnegative(),
    updatedAtISO: z.string().datetime(),
    modules: z.record(z.string(), contentIndexEntrySchema),
  })
  .strict();
type MantleMeta = z.infer<typeof metaSchema>;

const metaPath = (track: TrackId): string => `${track}/meta`;
const modulePath = (track: TrackId, moduleId: string): string =>
  `${track}/m/${encodeURIComponent(moduleId)}`;

function createHttpClient(namespace: string): MantleClient {
  const root = `${API_ROOT}/${encodeURIComponent(namespace)}`;

  const request = async (
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<Response | null> => {
    const response = await fetch(`${root}/${path}`, {
      method,
      signal: AbortSignal.timeout(8_000),
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

    if (response.status === 404) return null;
    if (!response.ok) {
      throw new MantleRequestError(
        response.status,
        `Hosted content store rejected ${method} ${path} with ${response.status}.`,
      );
    }
    return response;
  };

  return {
    async get(path) {
      const response = await request('GET', path);
      if (!response) return null;
      let value: unknown;
      try {
        value = (await response.json()) as unknown;
      } catch {
        throw new MantleRequestError(500, 'Hosted content store returned invalid JSON.');
      }
      return { value, etag: response.headers.get('etag') };
    },

    async set(path, value) {
      await request('POST', path, value);
    },

    async remove(path) {
      await request('DELETE', path);
    },
  };
}

function indexEntryFromStored(stored: StoredModuleOverride): ContentIndexEntry {
  const { updatedAtISO, ...override } = stored;
  return contentIndexEntrySchema.parse({
    ...(override.title !== undefined ? { title: override.title } : {}),
    ...(override.shortTitle !== undefined ? { shortTitle: override.shortTitle } : {}),
    ...(override.summary !== undefined ? { summary: override.summary } : {}),
    ...(override.tagline !== undefined ? { tagline: override.tagline } : {}),
    ...(override.weightage !== undefined ? { weightage: override.weightage } : {}),
    ...(override.sourceTag !== undefined ? { sourceTag: override.sourceTag } : {}),
    updatedAtISO,
  });
}

const sameModule = (left: StoredModuleOverride | undefined, right: StoredModuleOverride | undefined): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

export function createMantleContentStore(options: MantleStoreOptions = {}): ContentStore {
  const namespace = options.namespace ?? DEFAULT_NAMESPACE;
  const client = options.client ?? createHttpClient(namespace);
  const lastRead = new Map<TrackId, TrackContentDoc>();

  const writeError = (error: unknown): never => {
    if (error instanceof MantleRequestError && error.status === 413) {
      throw new ContentValidationError(
        'This edit is too large for the hosted content store. Shorten it and try again.',
      );
    }
    throw error;
  };

  const readMeta = async (track: TrackId): Promise<MantleMeta | null> => {
    const entry = await client.get(metaPath(track));
    if (!entry) return null;
    const parsed = metaSchema.safeParse(entry.value);
    if (!parsed.success) {
      throw new Error('Stored content index does not match the content contract.');
    }
    return parsed.data;
  };

  const readModuleEntry = async (
    track: TrackId,
    moduleId: string,
  ): Promise<StoredModuleOverride | null> => {
    const entry = await client.get(modulePath(track, moduleId));
    if (!entry) return null;
    const parsed = storedModuleOverrideSchema.safeParse(entry.value);
    if (!parsed.success) {
      throw new Error(`Stored override for ${moduleId} does not match the content contract.`);
    }
    return parsed.data;
  };

  const putModuleEntry = async (
    track: TrackId,
    moduleId: string,
    stored: StoredModuleOverride,
  ): Promise<void> => {
    try {
      await client.set(modulePath(track, moduleId), stored);
    } catch (error) {
      return writeError(error);
    }
  };

  const removeModuleEntry = async (track: TrackId, moduleId: string): Promise<void> => {
    try {
      await client.remove(modulePath(track, moduleId));
    } catch (error) {
      return writeError(error);
    }
  };

  const putMeta = async (track: TrackId, doc: TrackContentDoc): Promise<void> => {
    const modules: Record<string, ContentIndexEntry> = {};
    for (const [moduleId, stored] of Object.entries(doc.modules)) {
      modules[moduleId] = indexEntryFromStored(stored);
    }
    const meta: MantleMeta = {
      version: doc.version,
      updatedAtISO: doc.updatedAtISO,
      modules,
    };
    try {
      await client.set(metaPath(track), metaSchema.parse(meta));
    } catch (error) {
      return writeError(error);
    }
  };

  const readTrack = async (track: TrackId): Promise<TrackContentDoc | null> => {
    const meta = await readMeta(track);
    if (!meta) return null;

    const entries = await Promise.all(
      Object.keys(meta.modules).map(async (moduleId) => {
        const stored = await readModuleEntry(track, moduleId);
        return [moduleId, stored] as const;
      }),
    );

    const modules: Record<string, StoredModuleOverride> = {};
    for (const [moduleId, stored] of entries) {
      if (stored) modules[moduleId] = { ...stored, updatedAtISO: meta.modules[moduleId].updatedAtISO };
    }

    const doc: TrackContentDoc = {
      version: meta.version,
      updatedAtISO: meta.updatedAtISO,
      modules,
    };
    lastRead.set(track, doc);
    return doc;
  };

  return {
    async read(track) {
      const doc = await readTrack(track);
      if (!doc) return null;
      return { doc, etag: String(doc.version) };
    },

    async write(track, next) {
      const previous = lastRead.get(track) ?? (await readTrack(track)) ?? emptyTrackDoc();
      const latest = await readMeta(track);
      if ((latest?.version ?? 0) !== previous.version) {
        throw new ContentStoreConflictError();
      }

      const ids = new Set([...Object.keys(previous.modules), ...Object.keys(next.modules)]);
      for (const moduleId of ids) {
        const before = previous.modules[moduleId];
        const after = next.modules[moduleId];
        if (!after) {
          if (before) await removeModuleEntry(track, moduleId);
        } else if (!sameModule(before, after)) {
          await putModuleEntry(track, moduleId, after);
        }
      }

      await putMeta(track, next);
      lastRead.set(track, structuredClone(next));
    },

    async readIndex(track): Promise<ContentIndexSnapshot | null> {
      const meta = await readMeta(track);
      if (!meta) return null;
      return {
        version: meta.version,
        updatedAtISO: meta.updatedAtISO,
        modules: meta.modules,
      };
    },

    async readModule(track, moduleId): Promise<ContentModuleSnapshot | null> {
      const meta = await readMeta(track);
      if (!meta) return null;
      const stored = meta.modules[moduleId] ? await readModuleEntry(track, moduleId) : null;
      return {
        version: meta.version,
        updatedAtISO: meta.updatedAtISO,
        override: stored,
      };
    },
  };
}
