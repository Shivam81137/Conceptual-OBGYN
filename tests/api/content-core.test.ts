import { describe, expect, it } from 'vitest';
import type { TrackId } from '../../client/src/types/tracks';
import type { TrackContentDoc } from '../../client/src/types/content';
import {
  ContentConflictError,
  ContentStoreConflictError,
  ContentValidationError,
  clearModuleOverride,
  emptyTrackDoc,
  getContentIndex,
  getModuleOverride,
  writeModuleOverride,
  type ContentStore,
} from '../../content-api/content-core';

class InMemoryStore implements ContentStore {
  doc: TrackContentDoc | null = null;
  etag: string | null = null;
  writes = 0;
  private counter = 0;

  async read(): Promise<{ doc: TrackContentDoc; etag: string | null } | null> {
    return this.doc ? { doc: structuredClone(this.doc), etag: this.etag } : null;
  }

  async write(_track: TrackId, doc: TrackContentDoc, etag: string | null): Promise<void> {
    this.writes += 1;
    if (etag !== this.etag) throw new ContentStoreConflictError();
    this.doc = structuredClone(doc);
    this.counter += 1;
    this.etag = `etag-${this.counter}`;
  }
}

/** Throws on the first write only, simulating a lost race that resolved itself. */
class FlakyStore extends InMemoryStore {
  private failed = false;

  override async write(_track: TrackId, doc: TrackContentDoc, etag: string | null): Promise<void> {
    if (!this.failed) {
      this.failed = true;
      this.writes += 1;
      throw new ContentStoreConflictError();
    }
    await super.write(_track, doc, etag);
  }
}

const firstOverride = {
  title: 'Edited title',
  summary: 'Edited summary',
  tagline: 'Edited tagline',
};

describe('content core', () => {
  it('serves an empty index and a null override for a fresh store', async () => {
    const store = new InMemoryStore();
    const index = await getContentIndex(store, 'NEET_PG');
    expect(index).toMatchObject({ track: 'NEET_PG', version: 0, modules: {} });
    expect(index.updatedAtISO).toBe(new Date(0).toISOString());

    const response = await getModuleOverride(store, 'NEET_PG', 'm1');
    expect(response).toMatchObject({ moduleId: 'm1', version: 0, override: null });
  });

  it('saves a module override and exposes it in the index', async () => {
    const store = new InMemoryStore();
    const result = await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: firstOverride,
    });

    expect(result.moduleId).toBe('m1');
    expect(result.version).toBe(1);

    const index = await getContentIndex(store, 'NEET_PG');
    expect(index.version).toBe(1);
    expect(index.modules.m1).toMatchObject({
      title: 'Edited title',
      summary: 'Edited summary',
      tagline: 'Edited tagline',
      updatedAtISO: result.updatedAtISO,
    });

    const moduleResponse = await getModuleOverride(store, 'NEET_PG', 'm1');
    expect(moduleResponse.override).toEqual(firstOverride);
  });

  it('rejects a stale base version and leaves the document untouched', async () => {
    const store = new InMemoryStore();
    await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: firstOverride,
    });

    const stale = writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: { title: 'Second writer' },
    });

    await expect(stale).rejects.toBeInstanceOf(ContentConflictError);
    await expect(stale).rejects.toMatchObject({ version: 1 });

    const moduleResponse = await getModuleOverride(store, 'NEET_PG', 'm1');
    expect(moduleResponse.override).toEqual(firstOverride);
  });

  it('rejects an override that breaks the field caps without touching the store', async () => {
    const store = new InMemoryStore();
    const invalid = writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: { notes: { s1: { heading: 'x'.repeat(201) } } },
    });

    await expect(invalid).rejects.toBeInstanceOf(ContentValidationError);
    expect(store.writes).toBe(0);
  });

  it('rejects a module override over the whole-module byte cap', async () => {
    const store = new InMemoryStore();
    const cell = 'x'.repeat(60);
    const sections: Record<string, unknown> = {};
    for (let section = 0; section < 30; section += 1) {
      sections[`s${section}`] = {
        table: {
          head: Array.from({ length: 12 }, () => 'head'),
          rows: Array.from({ length: 40 }, () => Array.from({ length: 12 }, () => cell)),
        },
      };
    }

    const oversized = writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: { notes: sections } as never,
    });

    await expect(oversized).rejects.toBeInstanceOf(ContentValidationError);
    expect(store.writes).toBe(0);
  });

  it('retries once after a store precondition failure', async () => {
    const store = new FlakyStore();
    const result = await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: firstOverride,
    });

    expect(result.version).toBe(1);
    expect(store.writes).toBe(2);
  });

  it('clears only the requested module and bumps the version', async () => {
    const store = new InMemoryStore();
    await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: firstOverride,
    });
    const second = await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm2',
      baseVersion: 1,
      override: { title: 'Keep me' },
    });

    const result = await clearModuleOverride(store, 'NEET_PG', 'm1');
    expect(result.version).toBe(second.version + 1);

    const index = await getContentIndex(store, 'NEET_PG');
    expect(Object.keys(index.modules)).toEqual(['m2']);
    expect(index.modules.m2.title).toBe('Keep me');
    expect((await getModuleOverride(store, 'NEET_PG', 'm1')).override).toBeNull();
  });

  it('refuses to revert from a stale base version', async () => {
    const store = new InMemoryStore();
    await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: firstOverride,
    });
    await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm2',
      baseVersion: 1,
      override: { title: 'Someone else' },
    });

    await expect(clearModuleOverride(store, 'NEET_PG', 'm1', 1)).rejects.toBeInstanceOf(
      ContentConflictError,
    );
    expect((await getModuleOverride(store, 'NEET_PG', 'm1')).override).toEqual(firstOverride);
  });

  it('replaces the whole override on the next save for a module', async () => {
    const store = new InMemoryStore();
    await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 0,
      override: firstOverride,
    });
    await writeModuleOverride(store, {
      track: 'NEET_PG',
      moduleId: 'm1',
      baseVersion: 1,
      override: { title: 'Only the title' },
    });

    const response = await getModuleOverride(store, 'NEET_PG', 'm1');
    expect(response.override).toEqual({ title: 'Only the title' });
  });

  it('exposes a stable empty document', () => {
    expect(emptyTrackDoc()).toMatchObject({ version: 0, modules: {} });
  });
});
