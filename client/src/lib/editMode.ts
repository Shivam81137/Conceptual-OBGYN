/**
 * Edit-mode unlock.
 *
 * The editor is hidden, not authenticated: opening a module with `?edit=1`
 * unlocks it for this browser and strips the parameter so the address bar
 * returns to a normal reader URL. There is no passcode by explicit decision —
 * see docs/superpowers/specs/2026-12-14-module-inline-editing-design.md.
 */

const UNLOCK_KEY = 'obgyn-edit-unlocked';

interface LocationLike {
  search?: string;
  pathname?: string;
  hash?: string;
}

function storage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

function currentLocation(): LocationLike | null {
  try {
    return typeof globalThis.location === 'undefined' ? null : globalThis.location;
  } catch {
    return null;
  }
}

function editParam(search: string | undefined): string | null {
  try {
    return new URLSearchParams(search ?? '').get('edit');
  } catch {
    return null;
  }
}

/** True when this browser has unlocked the editor, or the URL asks for it. */
export function isEditUnlocked(): boolean {
  try {
    if (storage()?.getItem(UNLOCK_KEY) === '1') return true;
  } catch {
    // Fall through to the URL check.
  }
  const location = currentLocation();
  return editParam(location?.search) === '1';
}

export function unlockEditMode(): void {
  try {
    storage()?.setItem(UNLOCK_KEY, '1');
  } catch {
    // Private mode with storage disabled — the URL unlock still works once.
  }
}

export function lockEditMode(): void {
  try {
    storage()?.removeItem(UNLOCK_KEY);
  } catch {
    // Nothing to lock out if storage is unavailable.
  }
}

/**
 * Reads `?edit=1` (unlock) or `?edit=0` (relock), applies it and removes the
 * parameter from the URL. Returns what it did, or null when neither was present.
 */
export type EditParamAction = 'unlock' | 'lock';

export function consumeEditParam(): EditParamAction | null {
  const location = currentLocation();
  const value = editParam(location?.search);
  if (!location || (value !== '1' && value !== '0')) return null;

  if (value === '1') unlockEditMode();
  else lockEditMode();

  try {
    const params = new URLSearchParams(location.search ?? '');
    params.delete('edit');
    const query = params.toString();
    const pathname = location.pathname || '/';
    const url = `${pathname}${query ? `?${query}` : ''}${location.hash ?? ''}`;
    globalThis.history.replaceState(null, '', url);
  } catch {
    // A failed cleanup leaves a harmless `?edit=1` in the address bar.
  }

  return value === '1' ? 'unlock' : 'lock';
}
