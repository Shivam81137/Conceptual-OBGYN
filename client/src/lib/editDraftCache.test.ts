import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearDraft, readDraft, saveDraft } from './editDraftCache';

class MemoryStorage {
  readonly map = new Map<string, string>();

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

const installStorage = (): MemoryStorage => {
  const storage = new MemoryStorage();
  vi.stubGlobal('localStorage', storage);
  return storage;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('edit draft cache', () => {
  it('round-trips a valid draft under a per-module key', () => {
    const storage = installStorage();
    const draft = {
      title: 'Hepatitis B in Pregnancy',
      notes: { 'hbv-framework': { heading: 'Framework', bullets: ['One', 'Two'] } },
    };

    saveDraft('pg-mod-20', draft);

    expect(storage.map.has('obgyn-content-draft:pg-mod-20')).toBe(true);
    expect(readDraft('pg-mod-20')).toEqual(draft);
  });

  it('keeps an in-progress draft with a temporarily empty field', () => {
    installStorage();
    const draft = { notes: { s1: { heading: '', bullets: ['One', ''] } } };

    saveDraft('pg-mod-20', draft);

    expect(readDraft('pg-mod-20')).toEqual(draft);
  });

  it('clears only when the stored draft is the one expected', () => {
    installStorage();
    saveDraft('pg-mod-20', { tagline: 'Newer text from another tab' });

    clearDraft('pg-mod-20', { tagline: 'The text this save sent' });
    expect(readDraft('pg-mod-20')).toEqual({ tagline: 'Newer text from another tab' });

    clearDraft('pg-mod-20', { tagline: 'Newer text from another tab' });
    expect(readDraft('pg-mod-20')).toBeNull();
  });

  it('returns null for invalid JSON', () => {
    const storage = installStorage();
    storage.map.set('obgyn-content-draft:pg-mod-20', '{not json');

    expect(readDraft('pg-mod-20')).toBeNull();
  });

  it('returns null for a draft that breaks the contract', () => {
    const storage = installStorage();
    storage.map.set(
      'obgyn-content-draft:pg-mod-20',
      JSON.stringify({ notes: { s1: { heading: 'x'.repeat(201) } } }),
    );

    expect(readDraft('pg-mod-20')).toBeNull();
  });

  it('clears only the requested draft', () => {
    const storage = installStorage();
    saveDraft('pg-mod-20', { tagline: 'Keep me' });
    saveDraft('pg-mod-08', { tagline: 'Remove me' });

    clearDraft('pg-mod-08');

    expect(readDraft('pg-mod-08')).toBeNull();
    expect(readDraft('pg-mod-20')).toEqual({ tagline: 'Keep me' });
    expect(storage.map.has('obgyn-content-draft:pg-mod-20')).toBe(true);
  });

  it('never throws when storage is unavailable or full', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => saveDraft('pg-mod-20', { title: 'X' })).not.toThrow();
    expect(readDraft('pg-mod-20')).toBeNull();
    expect(() => clearDraft('pg-mod-20')).not.toThrow();

    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => undefined,
    });
    expect(() => saveDraft('pg-mod-20', { title: 'X' })).not.toThrow();
  });
});
