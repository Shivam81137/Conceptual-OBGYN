/**
 * Draft autosave for the in-site editor.
 *
 * A draft is the doctor's whole in-progress override for one module. It lives
 * in localStorage so a refresh, a crash or an accidental tab close does not
 * throw away typed text; saving the module replaces the draft with the saved
 * baseline. Storage is always best-effort — a full or disabled store must never
 * stop the editor from working.
 */

import { moduleOverrideDraftSchema, type ModuleOverride } from '@/types/content';

const DRAFT_PREFIX = 'obgyn-content-draft:';

const draftKey = (moduleId: string): string => `${DRAFT_PREFIX}${moduleId}`;

function resolveStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    // Accessing localStorage throws in some privacy modes.
    return null;
  }
}

export function saveDraft(moduleId: string, draft: ModuleOverride): void {
  const storage = resolveStorage();
  if (!storage) return;
  try {
    storage.setItem(draftKey(moduleId), JSON.stringify(draft));
  } catch {
    // Quota exceeded — the in-memory draft is still safe until the next save.
  }
}

export function readDraft(moduleId: string): ModuleOverride | null {
  const storage = resolveStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(draftKey(moduleId));
    if (!raw) return null;
    const parsed = moduleOverrideDraftSchema.safeParse(JSON.parse(raw) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function clearDraft(moduleId: string, expected?: ModuleOverride): void {
  const storage = resolveStorage();
  if (!storage) return;
  try {
    if (expected !== undefined) {
      const raw = storage.getItem(draftKey(moduleId));
      /* Only the draft this save actually sent may be removed. A different
         value means another tab typed after the save started. */
      if (raw !== JSON.stringify(expected)) return;
    }
    storage.removeItem(draftKey(moduleId));
  } catch {
    // Nothing useful to do; the draft is simply retried on the next clear.
  }
}
