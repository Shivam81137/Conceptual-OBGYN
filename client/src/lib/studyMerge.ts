import type { StudyStatePayload } from '@/types/history';

/**
 * Pure study-state merge + device-ownership rules, kept separate from the sync
 * hook so the guest→account merge and per-user isolation are unit-testable.
 *
 * Ownership: the persisted local study stores are unscoped (one copy per
 * browser), so a marker records whose data they currently hold:
 *   - `guest`        — work done signed-out; merges into the FIRST account
 *                      that signs in, then the marker becomes that user id so
 *                      the same guest work can never merge into a second one.
 *   - `<userId>`     — that account's data (possibly with offline edits).
 *   - absent         — legacy/first run; treated as guest.
 * If a different user signs in while the marker names someone else, the local
 * copy is wiped before syncing instead of being merged into their account.
 */
export const STUDY_OWNER_STORAGE_KEY = 'conceptual-obgyn:study-owner-v1';
export const GUEST_OWNER = 'guest';

export type LocalDataAction =
  /** Local work is guest work (or legacy): merge it into this account once. */
  | 'merge-guest'
  /** Local copy already belongs to this account: merge (offline edits survive). */
  | 'merge-own'
  /** Local copy belongs to a different account: wipe it, never merge. */
  | 'clear-other';

export const decideLocalDataAction = (owner: string | null, userId: string): LocalDataAction => {
  if (owner === null || owner === GUEST_OWNER) return 'merge-guest';
  return owner === userId ? 'merge-own' : 'clear-other';
};

export const readStudyOwner = (): string | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(STUDY_OWNER_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const writeStudyOwner = (owner: string): void => {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STUDY_OWNER_STORAGE_KEY, owner);
  } catch {
    /* storage unavailable — sync still works, isolation falls back to in-tab state */
  }
};

const MAX_SAVED_PEARLS = 200;

/**
 * Union of two study states; nothing either side recorded is lost.
 *  - cardRatings: the more recent review wins per card.
 *  - mcqAnswers: answers are locked once given; on conflict the `account`
 *    (second) side wins, matching the server merge (`{...client, ...server}`).
 *  - openedModules: earliest open wins.
 *  - lastModuleByTrack: the device (`local`, first) side wins — it is the
 *    most recent resume point.
 *  - savedPearls: union by id, newest first, capped like the recall store.
 */
export const mergeStudyStates = (local: StudyStatePayload, account: StudyStatePayload): StudyStatePayload => {
  const cardRatings = { ...account.cardRatings };
  for (const [cardId, record] of Object.entries(local.cardRatings)) {
    const existing = cardRatings[cardId];
    if (!existing || record.reviewedAtISO > existing.reviewedAtISO) cardRatings[cardId] = record;
  }

  const openedModules = { ...account.openedModules };
  for (const [moduleId, openedAtISO] of Object.entries(local.openedModules)) {
    const existing = openedModules[moduleId];
    if (!existing || openedAtISO < existing) openedModules[moduleId] = openedAtISO;
  }

  const pearlsById = new Map(account.savedPearls.map((pearl) => [pearl.id, pearl]));
  for (const pearl of local.savedPearls) {
    if (!pearlsById.has(pearl.id)) pearlsById.set(pearl.id, pearl);
  }
  const savedPearls = [...pearlsById.values()]
    .sort((a, b) => (a.savedAtISO < b.savedAtISO ? 1 : a.savedAtISO > b.savedAtISO ? -1 : 0))
    .slice(0, MAX_SAVED_PEARLS);

  const mcqAnswers = { ...local.mcqAnswers, ...account.mcqAnswers };
  /* Correctness follows the winning (account-first) answer for each key. */
  const mcqCorrect: Record<string, boolean> = {};
  for (const key of Object.keys(mcqAnswers)) {
    const verdict = key in account.mcqAnswers ? account.mcqCorrect?.[key] : local.mcqCorrect?.[key];
    if (verdict !== undefined) mcqCorrect[key] = verdict;
  }

  return {
    cardRatings,
    mcqAnswers,
    mcqCorrect,
    openedModules,
    lastModuleByTrack: { ...account.lastModuleByTrack, ...local.lastModuleByTrack },
    savedPearls,
  };
};

/** True when merging `local` into `account` would add/change anything. */
export const studyStateAddsData = (local: StudyStatePayload, account: StudyStatePayload): boolean => {
  const merged = mergeStudyStates(local, account);
  return (
    Object.keys(merged.cardRatings).length !== Object.keys(account.cardRatings).length ||
    Object.keys(merged.mcqAnswers).length !== Object.keys(account.mcqAnswers).length ||
    Object.keys(merged.openedModules).length !== Object.keys(account.openedModules).length ||
    merged.savedPearls.length !== account.savedPearls.length ||
    Object.entries(merged.cardRatings).some(
      ([id, record]) => account.cardRatings[id]?.reviewedAtISO !== record.reviewedAtISO,
    )
  );
};
