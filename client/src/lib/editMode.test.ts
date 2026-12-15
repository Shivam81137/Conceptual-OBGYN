import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeEditParam, isEditUnlocked, lockEditMode, unlockEditMode } from './editMode';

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

interface Environment {
  storage: MemoryStorage;
  replaceState: ReturnType<typeof vi.fn>;
}

const installEnvironment = (search: string): Environment => {
  const storage = new MemoryStorage();
  const replaceState = vi.fn();
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('location', { search, pathname: '/studio/pg', hash: '' });
  vi.stubGlobal('history', { replaceState });
  return { storage, replaceState };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('edit mode', () => {
  it('is locked when nothing unlocked it', () => {
    installEnvironment('');
    expect(isEditUnlocked()).toBe(false);
  });

  it('unlocks and remembers the choice', () => {
    installEnvironment('');

    unlockEditMode();
    expect(isEditUnlocked()).toBe(true);

    lockEditMode();
    expect(isEditUnlocked()).toBe(false);
  });

  it('consumes ?edit=1, strips it from the URL and persists the unlock', () => {
    const { storage, replaceState } = installEnvironment('?edit=1&tab=notes');

    expect(consumeEditParam()).toBe('unlock');
    expect(storage.getItem('obgyn-edit-unlocked')).toBe('1');
    expect(isEditUnlocked()).toBe(true);

    expect(replaceState).toHaveBeenCalledTimes(1);
    const url = String(replaceState.mock.calls[0]?.[2]);
    expect(url).not.toContain('edit=1');
    expect(url).toContain('tab=notes');
    expect(url.startsWith('/studio/pg?')).toBe(true);
  });

  it('consumes ?edit=0 and relocks the browser', () => {
    const { storage, replaceState } = installEnvironment('?edit=0');
    storage.setItem('obgyn-edit-unlocked', '1');

    expect(consumeEditParam()).toBe('lock');
    expect(isEditUnlocked()).toBe(false);
    expect(replaceState).toHaveBeenCalledTimes(1);
  });

  it('ignores an unrelated search string', () => {
    const { replaceState } = installEnvironment('?tab=notes');

    expect(consumeEditParam()).toBeNull();
    expect(replaceState).not.toHaveBeenCalled();
  });
});
