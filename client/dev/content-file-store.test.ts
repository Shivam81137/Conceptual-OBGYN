import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { TrackContentDoc } from '../src/types/content';
import { ContentStoreConflictError } from '../../content-api/content-core';
import { createFileContentStore } from './content-file-store';

const docAt = (version: number): TrackContentDoc => ({
  version,
  updatedAtISO: new Date(1_700_000_000_000 + version * 1_000).toISOString(),
  modules:
    version === 0
      ? {}
      : { m1: { title: `edited v${version}`, updatedAtISO: new Date(1_700_000_000_000 + version * 1_000).toISOString() } },
});

const directories: string[] = [];

const tempDirectory = async (): Promise<string> => {
  const directory = await mkdtemp(join(tmpdir(), 'obgyn-content-'));
  directories.push(directory);
  return directory;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('file content store', () => {
  it('returns null for a missing file', async () => {
    const store = createFileContentStore(await tempDirectory());
    await expect(store.read('NEET_PG')).resolves.toBeNull();
  });

  it('round-trips a document with an etag and creates the directory', async () => {
    const directory = await tempDirectory();
    const store = createFileContentStore(directory);

    await store.write('NEET_PG', docAt(1), null);
    const snapshot = await store.read('NEET_PG');

    expect(snapshot?.doc).toEqual(docAt(1));
    expect(typeof snapshot?.etag).toBe('string');
    expect(snapshot?.etag).not.toBe('');
    expect(existsSync(join(directory, 'content', 'NEET_PG.json'))).toBe(true);
  });

  it('rejects a stale etag without changing the file', async () => {
    const store = createFileContentStore(await tempDirectory());
    await store.write('NEET_PG', docAt(1), null);

    await expect(store.write('NEET_PG', docAt(2), null)).rejects.toBeInstanceOf(
      ContentStoreConflictError,
    );
    await expect(store.read('NEET_PG')).resolves.toMatchObject({ doc: { version: 1 } });
  });

  it('serialises five read-modify-write cycles to version five', async () => {
    const store = createFileContentStore(await tempDirectory());

    for (let version = 1; version <= 5; version += 1) {
      const snapshot = await store.read('NEET_PG');
      await store.write('NEET_PG', docAt(version), snapshot?.etag ?? null);
    }

    const snapshot = await store.read('NEET_PG');
    expect(snapshot?.doc.version).toBe(5);
    expect(snapshot?.doc.modules.m1?.title).toBe('edited v5');
  });
});
