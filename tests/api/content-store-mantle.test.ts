import { describe, expect, it } from 'vitest';
import {
  ContentConflictError,
  clearModuleOverride,
  getContentIndex,
  getModuleOverride,
  writeModuleOverride,
} from '../../content-api/content-core';
import {
  createMantleContentStore,
  type MantleClient,
  type MantleEntry,
} from '../../content-api/content-store-mantle';
import { createDefaultContentStore } from '../../content-api/content-store-select';

class MemoryMantleClient implements MantleClient {
  readonly entries = new Map<string, unknown>();
  readonly gets: string[] = [];

  async get(path: string): Promise<MantleEntry | null> {
    this.gets.push(path);
    if (!this.entries.has(path)) return null;
    return { value: structuredClone(this.entries.get(path)), etag: null };
  }

  async set(path: string, value: unknown): Promise<void> {
    this.entries.set(path, structuredClone(value));
  }

  async remove(path: string): Promise<void> {
    this.entries.delete(path);
  }
}

const createStore = (client: MemoryMantleClient) =>
  createMantleContentStore({ client, namespace: 'test-namespace' });

const saveTrack = (
  store: ReturnType<typeof createStore>,
  track: 'NEET_PG' | 'NEET_UG',
  moduleId: string,
  override: Record<string, unknown>,
  baseVersion: number,
) =>
  writeModuleOverride(store, {
    track,
    moduleId,
    baseVersion,
    override,
  });

const save = (
  store: ReturnType<typeof createStore>,
  moduleId: string,
  override: Record<string, unknown>,
  baseVersion: number,
) =>
  writeModuleOverride(store, {
    track: 'NEET_PG',
    moduleId,
    baseVersion,
    override,
  });

describe('Mantle content store', () => {
  it('serves the directory index from meta without reading module bodies', async () => {
    const client = new MemoryMantleClient();
    const store = createStore(client);

    await save(store, 'm1', { title: 'Edited TORCH' }, 0);
    client.gets.length = 0;

    const index = await getContentIndex(store, 'NEET_PG');

    expect(index.version).toBe(1);
    expect(index.modules.m1.title).toBe('Edited TORCH');
    expect(client.gets).toEqual(['NEET_PG/meta']);
  });

  it('keeps PG and UG edits, versions and module lookup isolated', async () => {
    const client = new MemoryMantleClient();
    const store = createStore(client);

    await saveTrack(store, 'NEET_PG', 'shared-id', { title: 'PG only' }, 0);

    const ugIndex = await getContentIndex(store, 'NEET_UG');
    const ugModule = await getModuleOverride(store, 'NEET_UG', 'shared-id');
    const pgModule = await getModuleOverride(store, 'NEET_PG', 'shared-id');

    expect(ugIndex.version).toBe(0);
    expect(ugIndex.modules).toEqual({});
    expect(ugModule.override).toBeNull();
    expect(ugModule.version).toBe(0);
    expect(pgModule.override).toEqual({ title: 'PG only' });
    expect(pgModule.version).toBe(1);
  });

  it('reads one module with the index version and no unrelated module bodies', async () => {
    const client = new MemoryMantleClient();
    const store = createStore(client);

    await save(store, 'm1', { title: 'Edited TORCH' }, 0);
    await save(store, 'm2', { title: 'Edited FGR' }, 1);
    client.gets.length = 0;

    const response = await getModuleOverride(store, 'NEET_PG', 'm2');

    expect(response.version).toBe(2);
    expect(response.override).toEqual({ title: 'Edited FGR' });
    expect(client.gets.sort()).toEqual(['NEET_PG/m/m2', 'NEET_PG/meta']);
  });

  it('keeps earlier module edits when a second module is saved', async () => {
    const client = new MemoryMantleClient();
    const store = createStore(client);

    await save(store, 'm1', { title: 'First' }, 0);
    await save(store, 'm2', { summary: 'Second' }, 1);

    const index = await getContentIndex(store, 'NEET_PG');
    expect(index.version).toBe(2);
    expect(index.modules.m1.title).toBe('First');
    expect(index.modules.m2.summary).toBe('Second');
  });

  it('removes the module entry when an override is reverted', async () => {
    const client = new MemoryMantleClient();
    const store = createStore(client);

    await save(store, 'm1', { title: 'First' }, 0);
    const result = await clearModuleOverride(store, 'NEET_PG', 'm1', 1);

    const index = await getContentIndex(store, 'NEET_PG');
    expect(result.version).toBe(2);
    expect(index.modules).toEqual({});
    expect(client.entries.has('NEET_PG/m/m1')).toBe(false);
  });

  it('rejects a stale base version without changing the stored document', async () => {
    const client = new MemoryMantleClient();
    const store = createStore(client);

    await save(store, 'm1', { title: 'First' }, 0);

    await expect(save(store, 'm2', { title: 'Stale' }, 0)).rejects.toBeInstanceOf(
      ContentConflictError,
    );

    const index = await getContentIndex(store, 'NEET_PG');
    expect(index.version).toBe(1);
    expect(index.modules.m2).toBeUndefined();
  });
});

describe('default content store selection', () => {
  it('uses the hosted Mantle store when no Blob credentials are configured', () => {
    const store = createDefaultContentStore({ env: {}, mantleClient: new MemoryMantleClient() });
    expect(typeof store.readIndex).toBe('function');
    expect(typeof store.readModule).toBe('function');
  });

  it('uses the Blob store when a Blob token is configured', () => {
    const store = createDefaultContentStore({
      env: { BLOB_READ_WRITE_TOKEN: 'token' },
      mantleClient: new MemoryMantleClient(),
    });
    expect(store.readIndex).toBeUndefined();
  });

  it('uses the Blob store when only a Blob store id is configured', () => {
    const store = createDefaultContentStore({
      env: { BLOB_STORE_ID: 'store' },
      mantleClient: new MemoryMantleClient(),
    });
    expect(store.readIndex).toBeUndefined();
  });

  it('lets an explicit store choice win over ambient credentials', () => {
    const store = createDefaultContentStore({
      env: { CONTENT_STORE: 'mantle', BLOB_READ_WRITE_TOKEN: 'token' },
      mantleClient: new MemoryMantleClient(),
    });
    expect(typeof store.readIndex).toBe('function');
  });
});
