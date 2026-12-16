import { describe, expect, it, vi } from 'vitest';
import { BlobPreconditionFailedError } from '@vercel/blob';
import { ContentStoreConflictError } from '../../content-api/content-core';
import { createBlobContentStore, type BlobClient } from '../../content-api/content-store-blob';
import type { TrackContentDoc } from '../../client/src/types/content';

const doc: TrackContentDoc = {
  version: 3,
  updatedAtISO: '2026-12-14T10:00:00.000Z',
  modules: {
    m1: { title: 'Edited', updatedAtISO: '2026-12-14T10:00:00.000Z' },
  },
};

const readResult = (text: string, etag = 'etag-3') => ({
  statusCode: 200 as const,
  stream: new Response(text).body as ReadableStream<Uint8Array>,
  blob: { etag },
});

const client = (overrides: Partial<BlobClient> = {}): BlobClient => ({
  get: vi.fn(async () => null),
  put: vi.fn(async () => ({})),
  ...overrides,
});

describe('blob content store', () => {
  it('returns null when the blob does not exist', async () => {
    const store = createBlobContentStore(client());
    await expect(store.read('NEET_PG')).resolves.toBeNull();
  });

  it('reads and validates the stored document with a consistent read', async () => {
    const get = vi.fn(async () => readResult(JSON.stringify(doc)));
    const store = createBlobContentStore(client({ get }));

    await expect(store.read('NEET_PG')).resolves.toEqual({ doc, etag: 'etag-3' });
    expect(get).toHaveBeenCalledWith('content/NEET_PG.json', { access: 'private', useCache: false });
  });

  it('writes with overwrite and the read etag', async () => {
    const put = vi.fn(async () => ({}));
    const store = createBlobContentStore(client({ put }));

    await store.write('NEET_PG', doc, 'etag-3');

    expect(put).toHaveBeenCalledWith(
      'content/NEET_PG.json',
      JSON.stringify(doc),
      expect.objectContaining({
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/json',
        cacheControlMaxAge: 60,
        ifMatch: 'etag-3',
      }),
    );
  });

  it('creates a missing blob without overwriting anything', async () => {
    const put = vi.fn(async () => ({}));
    const store = createBlobContentStore(client({ put }));

    await store.write('NEET_PG', doc, null);

    expect(put).toHaveBeenCalledWith(
      'content/NEET_PG.json',
      JSON.stringify(doc),
      expect.objectContaining({ allowOverwrite: false }),
    );
  });

  it('maps a failed precondition to a store conflict', async () => {
    const put = vi.fn(async () => {
      throw new BlobPreconditionFailedError();
    });
    const store = createBlobContentStore(client({ put }));

    await expect(store.write('NEET_PG', doc, 'etag-3')).rejects.toBeInstanceOf(
      ContentStoreConflictError,
    );
  });
});
