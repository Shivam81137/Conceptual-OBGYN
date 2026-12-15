import { create } from 'zustand';
import type { ModuleOverride } from '@/types/content';

/**
 * In-memory edit session for one module.
 *
 * The draft is a sparse `ModuleOverride`: only the fields the doctor touched
 * are present, and every edit replaces the objects along its path instead of
 * mutating them, so React can compare by reference and the baseline stays a
 * trustworthy snapshot for dirty checks and Discard.
 */

export type ContentEditStatus = 'idle' | 'saving' | 'saved' | 'error';

/** `['notes', 'hbv-framework', 'bullets', 1]` — object keys and array indexes. */
export type EditPath = readonly (string | number)[];

export interface ContentEditState {
  moduleId: string | null;
  baseVersion: number;
  draft: ModuleOverride;
  baseline: ModuleOverride;
  status: ContentEditStatus;
  error: string | null;
  /** True when the last save failed because another editor saved first. */
  conflict: boolean;
  begin: (moduleId: string, baseVersion: number, draft: ModuleOverride | null, baseline?: ModuleOverride | null) => void;
  setAt: (path: EditPath, value: unknown) => void;
  resetDraft: () => void;
  discard: () => void;
  setSaving: () => void;
  /** Returns true when edits typed during the save were kept (still dirty). */
  setSaved: (sentDraft: ModuleOverride, version: number) => boolean;
  setError: (message: string, conflict?: boolean) => void;
  end: () => void;
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }

  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every(
    (key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]),
  );
}

function deepSet(container: unknown, path: EditPath, value: unknown): unknown {
  if (path.length === 0) return value;

  const head = path[0];
  const rest = path.slice(1);

  if (typeof head === 'number') {
    const next: unknown[] = Array.isArray(container) ? container.slice() : [];
    next[head] = deepSet(next[head], rest, value);
    return next;
  }

  const base =
    container && typeof container === 'object' && !Array.isArray(container)
      ? { ...(container as Record<string, unknown>) }
      : {};
  base[head] = deepSet(base[head], rest, value);
  return base;
}

const EMPTY: ModuleOverride = {};

export const useContentEditStore = create<ContentEditState>()((set, get) => ({
  moduleId: null,
  baseVersion: 0,
  draft: EMPTY,
  baseline: EMPTY,
  status: 'idle',
  error: null,
  conflict: false,

  begin: (moduleId, baseVersion, draft, baseline) => {
    const nextDraft = draft ?? EMPTY;
    /* An explicit `null` means "no saved override" and must stay distinct
       from "argument omitted", which seeds the baseline from the draft. */
    const nextBaseline = baseline === undefined ? nextDraft : (baseline ?? EMPTY);
    set({
      moduleId,
      baseVersion,
      draft: nextDraft,
      baseline: nextBaseline,
      status: 'idle',
      error: null,
      conflict: false,
    });
  },

  setAt: (path, value) => {
    const { draft, status } = get();
    set({
      draft: deepSet(draft, path, value) as ModuleOverride,
      status: status === 'saving' ? 'saving' : 'idle',
      error: null,
      conflict: false,
    });
  },

  resetDraft: () => {
    set({ draft: get().baseline, status: 'idle', error: null, conflict: false });
  },

  discard: () => {
    set({ draft: get().baseline, status: 'idle', error: null, conflict: false });
  },

  setSaving: () => {
    set({ status: 'saving', error: null, conflict: false });
  },

  setSaved: (sentDraft, version) => {
    const { draft } = get();
    /* A doctor can keep typing while the request is in flight. Those newer
       characters are the current draft, not the snapshot that was sent. */
    const keptNewer = !deepEqual(draft, sentDraft);
    set({
      draft,
      baseline: sentDraft,
      baseVersion: version,
      status: keptNewer ? 'idle' : 'saved',
      error: null,
      conflict: false,
    });
    return keptNewer;
  },

  setError: (message, conflict = false) => {
    set({ status: 'error', error: message, conflict });
  },

  end: () => {
    set({
      moduleId: null,
      baseVersion: 0,
      draft: EMPTY,
      baseline: EMPTY,
      status: 'idle',
      error: null,
      conflict: false,
    });
  },
}));

/** A module is dirty only while it is open and the draft differs from baseline. */
export function selectIsDirty(
  state: Pick<ContentEditState, 'moduleId' | 'draft' | 'baseline'>,
): boolean {
  if (state.moduleId === null) return false;
  return !deepEqual(state.draft, state.baseline);
}

/** Order-insensitive comparison, unlike `JSON.stringify`. */
export function overridesEqual(a: ModuleOverride, b: ModuleOverride): boolean {
  return deepEqual(a, b);
}
