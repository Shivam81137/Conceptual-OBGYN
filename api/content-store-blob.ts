import { BlobError, BlobPreconditionFailedError, get, put, type PutCommandOptions } from '@vercel/blob';
import { trackContentDocSchema, type TrackContentDoc } from '../client/src/types/content';
import type { TrackId } from '../client/src/types/tracks';
import { ContentStoreConflictError, type ContentStore } from './content-core';

/**
 * Private Vercel Blob adapter.
 *
 * One JSON document per track at `content/<track>.json`. Reads bypass the CDN so
 * a save is visible on the next request, and writes are conditional on the ETag
 * that was read, which turns two concurrent editors into a 409 instead of a
 * silent lost update.
 */

const BLOB_PREFIX = 'content';

export interface BlobReadResult {
  statusCode: number;
  stream: ReadableStream<Uint8Array> | null;
  blob: { etag: string };
}

/** Narrow surface so the adapter can be exercised with a fake client. */
export interface BlobClient {
  get(
    pathname: string,
    options: { access: 'private'; useCache: boolean },
  ): Promise<BlobReadResult | null>;
  put(pathname: string, body: string, options: Record<string, unknown>): Promise<unknown>;
}

const pathnameFor = (track: TrackId): string => `${BLOB_PREFIX}/${track}.json`;

const isPreconditionFailure = (error: unknown): boolean =>
  error instanceof BlobPreconditionFailedError ||
  (error instanceof BlobError && /precondition|exist|overwrite/i.test(error.message));

function assertConfigured(): void {
  const hasToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
  const hasStore = Boolean(process.env.BLOB_STORE_ID);
  // `VERCEL` is always set on a deployment; the SDK resolves OIDC itself there.
  if (hasToken || hasStore || Boolean(process.env.VERCEL)) return;
  throw new Error(
    'Content storage is not configured. Connect a private Vercel Blob store to this project ' +
      '(BLOB_STORE_ID + OIDC) or set BLOB_READ_WRITE_TOKEN.',
  );
}

function defaultClient(): BlobClient {
  return {
    get: async (pathname, options) => {
      const result = await get(pathname, options);
      if (!result || result.statusCode !== 200) return null;
      return { statusCode: result.statusCode, stream: result.stream, blob: { etag: result.blob.etag } };
    },
    put: (pathname, body, options) => put(pathname, body, options as unknown as PutCommandOptions),
  };
}

async function readText(result: BlobReadResult): Promise<string> {
  if (!result.stream) return '';
  return new Response(result.stream).text();
}

export function createBlobContentStore(deps?: BlobClient): ContentStore {
  if (!deps) assertConfigured();
  const client = deps ?? defaultClient();

  return {
    async read(track: TrackId): Promise<{ doc: TrackContentDoc; etag: string | null } | null> {
      const result = await client.get(pathnameFor(track), { access: 'private', useCache: false });
      if (!result) return null;

      const text = await readText(result);
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error(`Stored content for ${track} is not valid JSON.`);
      }

      const parsed = trackContentDocSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(`Stored content for ${track} does not match the content contract.`);
      }
      return { doc: parsed.data, etag: result.blob.etag };
    },

    async write(track: TrackId, doc: TrackContentDoc, etag: string | null): Promise<void> {
      try {
        await client.put(pathnameFor(track), JSON.stringify(doc), {
          access: 'private',
          addRandomSuffix: false,
          // A brand-new document must not overwrite one created by a racing writer.
          allowOverwrite: etag !== null,
          contentType: 'application/json',
          cacheControlMaxAge: 60,
          ...(etag !== null ? { ifMatch: etag } : {}),
        });
      } catch (error) {
        if (isPreconditionFailure(error)) throw new ContentStoreConflictError();
        throw error;
      }
    },
  };
}
