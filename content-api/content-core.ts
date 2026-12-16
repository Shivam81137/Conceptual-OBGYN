import type { TrackId } from '../client/src/types/tracks';
import {
  CONTENT_LIMITS,
  contentIndexEntrySchema,
  moduleOverrideSchema,
  saveOverrideRequestSchema,
  type ContentIndex,
  type ContentIndexEntry,
  type ModuleOverride,
  type ModuleOverrideResponse,
  type SaveOverrideRequest,
  type SaveOverrideResult,
  type StoredModuleOverride,
  type TrackContentDoc,
} from '../client/src/types/content';

/**
 * Content override core — storage-agnostic.
 *
 * The Vercel function and the local dev middleware both drive this module
 * through a `ContentStore`. Keeping the version checks, validation and retry
 * loop here means the two runtimes cannot drift apart.
 */

/** API-level conflict: the caller's `baseVersion` is stale (rendered as 409). */
export class ContentConflictError extends Error {
  readonly version: number;
  readonly updatedAtISO: string;

  constructor(version: number, updatedAtISO: string) {
    super('This module changed since you opened it.');
    this.name = 'ContentConflictError';
    this.version = version;
    this.updatedAtISO = updatedAtISO;
  }
}

/** Adapter-level conflict: the blob/file changed between read and write. */
export class ContentStoreConflictError extends Error {
  constructor(message = 'The stored content changed while writing.') {
    super(message);
    this.name = 'ContentStoreConflictError';
  }
}

/** The payload itself is unacceptable (shape, length or size). */
export class ContentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentValidationError';
  }
}

export interface ContentStoreSnapshot {
  doc: TrackContentDoc;
  etag: string | null;
}

/** Directory projection without loading every module body. */
export interface ContentIndexSnapshot {
  version: number;
  updatedAtISO: string;
  modules: Record<string, ContentIndexEntry>;
}

/** One module plus the track version, without loading unrelated modules. */
export interface ContentModuleSnapshot {
  version: number;
  updatedAtISO: string;
  override: StoredModuleOverride | null;
}

export interface ContentStore {
  read(track: TrackId): Promise<ContentStoreSnapshot | null>;
  /** Must throw `ContentStoreConflictError` when `etag` is stale. */
  write(track: TrackId, doc: TrackContentDoc, etag: string | null): Promise<void>;
  /**
   * Optional fast paths for stores that keep modules in separate records.
   * The Blob/file stores keep one document per track and omit these.
   */
  readIndex?(track: TrackId): Promise<ContentIndexSnapshot | null>;
  readModule?(track: TrackId, moduleId: string): Promise<ContentModuleSnapshot | null>;
}

const EPOCH = new Date(0).toISOString();

export function emptyTrackDoc(): TrackContentDoc {
  return { version: 0, updatedAtISO: EPOCH, modules: {} };
}

async function loadDoc(
  store: ContentStore,
  track: TrackId,
): Promise<ContentStoreSnapshot> {
  return (await store.read(track)) ?? { doc: emptyTrackDoc(), etag: null };
}

function indexEntry(stored: StoredModuleOverride): ContentIndexEntry {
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

function overrideOf(stored: StoredModuleOverride): ModuleOverride {
  const { updatedAtISO: _updatedAtISO, ...override } = stored;
  return override;
}

export async function getContentIndex(store: ContentStore, track: TrackId): Promise<ContentIndex> {
  if (store.readIndex) {
    const index = await store.readIndex(track);
    return {
      track,
      version: index?.version ?? 0,
      updatedAtISO: index?.updatedAtISO ?? EPOCH,
      modules: index?.modules ?? {},
    };
  }

  const { doc } = await loadDoc(store, track);
  const modules: Record<string, ContentIndexEntry> = {};
  for (const [moduleId, stored] of Object.entries(doc.modules)) {
    modules[moduleId] = indexEntry(stored);
  }
  return { track, version: doc.version, updatedAtISO: doc.updatedAtISO, modules };
}

export async function getModuleOverride(
  store: ContentStore,
  track: TrackId,
  moduleId: string,
): Promise<ModuleOverrideResponse> {
  if (store.readModule) {
    const snapshot = await store.readModule(track, moduleId);
    return {
      moduleId,
      version: snapshot?.version ?? 0,
      updatedAtISO: snapshot?.updatedAtISO ?? EPOCH,
      override: snapshot?.override ? overrideOf(snapshot.override) : null,
    };
  }

  const { doc } = await loadDoc(store, track);
  const stored = doc.modules[moduleId];
  return {
    moduleId,
    version: doc.version,
    updatedAtISO: doc.updatedAtISO,
    override: stored ? overrideOf(stored) : null,
  };
}

function assertOverrideSize(override: ModuleOverride): void {
  const bytes = new TextEncoder().encode(JSON.stringify(override)).byteLength;
  if (bytes > CONTENT_LIMITS.maxModuleBytes) {
    throw new ContentValidationError(
      `This module's edits are too large (${bytes} bytes; limit ${CONTENT_LIMITS.maxModuleBytes}).`,
    );
  }
}

async function withWriteRetry<T>(attempt: () => Promise<T>, latest: () => Promise<ContentStoreSnapshot>): Promise<T> {
  try {
    return await attempt();
  } catch (error) {
    if (!(error instanceof ContentStoreConflictError)) throw error;
    try {
      return await attempt();
    } catch (retryError) {
      if (retryError instanceof ContentStoreConflictError) {
        const snapshot = await latest();
        throw new ContentConflictError(snapshot.doc.version, snapshot.doc.updatedAtISO);
      }
      throw retryError;
    }
  }
}

export async function writeModuleOverride(
  store: ContentStore,
  request: SaveOverrideRequest,
): Promise<SaveOverrideResult> {
  const parsed = saveOverrideRequestSchema.safeParse(request);
  if (!parsed.success) {
    throw new ContentValidationError('The save request does not match the content contract.');
  }
  const validated = parsed.data;
  assertOverrideSize(validated.override);

  const attempt = async (): Promise<SaveOverrideResult> => {
    const { doc, etag } = await loadDoc(store, validated.track);
    if (doc.version !== validated.baseVersion) {
      throw new ContentConflictError(doc.version, doc.updatedAtISO);
    }

    const updatedAtISO = new Date().toISOString();
    const next: TrackContentDoc = {
      version: doc.version + 1,
      updatedAtISO,
      modules: {
        ...doc.modules,
        [validated.moduleId]: { ...validated.override, updatedAtISO },
      },
    };

    await store.write(validated.track, next, etag);
    return { moduleId: validated.moduleId, version: next.version, updatedAtISO };
  };

  return withWriteRetry(attempt, () => loadDoc(store, validated.track));
}

export async function clearModuleOverride(
  store: ContentStore,
  track: TrackId,
  moduleId: string,
  baseVersion?: number,
): Promise<SaveOverrideResult> {
  const attempt = async (): Promise<SaveOverrideResult> => {
    const { doc, etag } = await loadDoc(store, track);
    if (baseVersion !== undefined && doc.version !== baseVersion) {
      throw new ContentConflictError(doc.version, doc.updatedAtISO);
    }
    const modules = { ...doc.modules };
    delete modules[moduleId];

    const updatedAtISO = new Date().toISOString();
    const next: TrackContentDoc = { version: doc.version + 1, updatedAtISO, modules };

    await store.write(track, next, etag);
    return { moduleId, version: next.version, updatedAtISO };
  };

  return withWriteRetry(attempt, () => loadDoc(store, track));
}

/** Re-export so the runtimes share one schema instance. */
export { moduleOverrideSchema };
