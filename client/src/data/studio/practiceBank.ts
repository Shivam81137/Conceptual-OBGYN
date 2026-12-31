/**
 * Extra practice bank for the PG modules: additional flashcards and rapid
 * MCQs beyond the 15 cards / 10 MCQs bundled in each module file, merged
 * into the Flashcards & Rapid MCQs tab when it opens.
 *
 * Content rule: every item is derived only from that module's own finalized
 * text (client/src/data/final-modules/module-NN.json), its overview, its
 * existing notes/cards/MCQs, its diagrams, or its Section 11 flowchart —
 * no invented doses, thresholds or citations. Each item carries the
 * finalized section it was drawn from. See PRACTICE_BANK_AUDIT.md.
 *
 * Data lives in per-module JSON chunks (client/src/data/practice-bank/)
 * loaded lazily, so the initial bundle does not grow.
 */

import type { StudioFlashcard, StudioMcq } from './types';

export interface PracticeFlashcard extends StudioFlashcard {
  /** Finalized section number this card was drawn from: "01"–"11". */
  sourceSection: string;
}

export interface PracticeMcq extends StudioMcq {
  /** Finalized section number this question was drawn from: "01"–"11". */
  sourceSection: string;
  /** True when the stem is a clinical vignette rather than direct recall. */
  caseBased?: boolean;
}

export interface PracticeBank {
  module: string;
  flashcards: PracticeFlashcard[];
  mcqs: PracticeMcq[];
}

/**
 * Extra item counts per PG module, kept static so directory rows and track
 * totals can show merged counts without loading every bank chunk. The
 * practice-bank test suite verifies these match the JSON files exactly.
 */
export const EXTRA_PRACTICE_COUNTS: Record<string, { flashcards: number; mcqs: number }> =
  Object.fromEntries(
    Array.from({ length: 41 }, (_, i) => [
      String(i + 1).padStart(2, '0'),
      { flashcards: 15, mcqs: 15 },
    ]),
  );

export function extraPracticeCounts(num: string): { flashcards: number; mcqs: number } {
  return EXTRA_PRACTICE_COUNTS[num] ?? { flashcards: 0, mcqs: 0 };
}

const loaders = new Map<string, () => Promise<{ default: PracticeBank }>>();
for (const [path, load] of Object.entries(
  import.meta.glob<{ default: PracticeBank }>('../practice-bank/practice-*.json'),
)) {
  const match = /practice-(\d{2})\.json$/.exec(path);
  if (match) loaders.set(match[1], load);
}

const cache = new Map<string, Promise<PracticeBank | null>>();

/**
 * Load one module's extra practice bank as a lazy chunk. Resolves null on
 * any failure so the UI can say so honestly while the bundled cards/MCQs
 * keep working.
 */
export function fetchPracticeBank(num: number | string): Promise<PracticeBank | null> {
  const key = String(num).padStart(2, '0');
  const hit = cache.get(key);
  if (hit) return hit;
  const load = loaders.get(key);
  if (!load) return Promise.resolve(null);
  const promise = load()
    .then((mod) => {
      const bank = mod.default;
      if (!bank || !Array.isArray(bank.flashcards) || !Array.isArray(bank.mcqs)) return null;
      return bank;
    })
    .catch((error: unknown) => {
      cache.delete(key);
      console.error(`Failed to load practice bank for module ${key}`, error);
      return null;
    });
  cache.set(key, promise);
  return promise;
}
