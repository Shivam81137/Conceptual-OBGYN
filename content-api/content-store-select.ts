import type { ContentStore } from './content-core';
import { createBlobContentStore } from './content-store-blob';
import { createMantleContentStore, type MantleClient } from './content-store-mantle';

/**
 * Chooses where doctor edits live.
 *
 * The default is the hosted MantleDB store so the deployed site works with no
 * dashboard setup. A connected private Vercel Blob store takes over when its
 * credentials exist; `CONTENT_STORE=blob|mantle` makes the choice explicit.
 * Keeping the choice deterministic avoids writing half the edits to one store
 * and half to another.
 */

export interface ContentStoreEnvironment {
  CONTENT_STORE?: string;
  BLOB_READ_WRITE_TOKEN?: string;
  BLOB_STORE_ID?: string;
}

export interface ContentStoreOptions {
  env?: ContentStoreEnvironment;
  mantleClient?: MantleClient;
}

export function createDefaultContentStore(options: ContentStoreOptions = {}): ContentStore {
  const env = options.env ?? process.env;

  if (env.CONTENT_STORE === 'blob') return createBlobContentStore();
  if (env.CONTENT_STORE === 'mantle') {
    return createMantleContentStore({ client: options.mantleClient });
  }
  if (env.BLOB_READ_WRITE_TOKEN || env.BLOB_STORE_ID) return createBlobContentStore();
  return createMantleContentStore({ client: options.mantleClient });
}
