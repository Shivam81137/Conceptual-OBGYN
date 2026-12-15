import { describe, expect, it } from 'vitest';
import type { ContentIndex, ModuleOverrideResponse } from '@/types/content';
import {
  clearContentCache,
  readIndexCache,
  readModuleCache,
  writeIndexCache,
  writeModuleCache,
  type ContentStorage,
} from './contentCache';

class MemoryStorage implements ContentStorage {
  readonly map = new Map<string, string>();

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const index: ContentIndex = {
  track: 'NEET_PG',
  version: 4,
  updatedAtISO: '2026-12-14T09:00:00.000Z',
  modules: {
    'pg-mod-20-hepatitis-b-pregnancy': {
      title: 'Hepatitis B in Pregnancy',
      updatedAtISO: '2026-12-14T09:00:00.000Z',
    },
  },
};

const moduleResponse: ModuleOverrideResponse = {
  moduleId: 'pg-mod-20-hepatitis-b-pregnancy',
  version: 4,
  updatedAtISO: '2026-12-14T09:00:00.000Z',
  override: { tagline: 'Edited tagline' },
};

describe('contentCache', () => {
  it('round-trips an index', () => {
    const storage = new MemoryStorage();
    writeIndexCache('NEET_PG', index, storage);
    expect(readIndexCache('NEET_PG', storage)).toEqual(index);
  });

  it('round-trips a module response', () => {
    const storage = new MemoryStorage();
    writeModuleCache('NEET_PG', moduleResponse.moduleId, moduleResponse, storage);
    expect(readModuleCache('NEET_PG', moduleResponse.moduleId, storage)).toEqual(moduleResponse);
  });

  it('returns null for invalid JSON', () => {
    const storage = new MemoryStorage();
    storage.setItem('obgyn-content-index:NEET_PG', '{not json');
    expect(readIndexCache('NEET_PG', storage)).toBeNull();
  });

  it('returns null when a payload fails its schema', () => {
    const storage = new MemoryStorage();
    storage.setItem('obgyn-content-index:NEET_PG', JSON.stringify({ ...index, version: -1 }));
    storage.setItem(
      'obgyn-content-module:NEET_PG:x',
      JSON.stringify({ ...moduleResponse, moduleId: '' }),
    );
    expect(readIndexCache('NEET_PG', storage)).toBeNull();
    expect(readModuleCache('NEET_PG', 'x', storage)).toBeNull();
  });

  it('swallows a quota error on write', () => {
    const storage: ContentStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    };
    expect(() => writeIndexCache('NEET_PG', index, storage)).not.toThrow();
    expect(() =>
      writeModuleCache('NEET_PG', moduleResponse.moduleId, moduleResponse, storage),
    ).not.toThrow();
  });

  it('clears every content key and leaves the rest alone', () => {
    const storage = new MemoryStorage();
    writeIndexCache('NEET_PG', index, storage);
    writeModuleCache('NEET_PG', moduleResponse.moduleId, moduleResponse, storage);
    storage.setItem('obgyn-content-draft:m1', '{}');
    storage.setItem('obgyn-theme', 'dark');

    clearContentCache(storage);

    expect(readIndexCache('NEET_PG', storage)).toBeNull();
    expect(readModuleCache('NEET_PG', moduleResponse.moduleId, storage)).toBeNull();
    expect(storage.getItem('obgyn-content-draft:m1')).toBeNull();
    expect(storage.getItem('obgyn-theme')).toBe('dark');
  });
});
