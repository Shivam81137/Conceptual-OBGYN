import { useEffect } from 'react';
import { syncHistory } from '@/api/history';
import { ApiError } from '@/api/client';
import {
  GUEST_OWNER,
  decideLocalDataAction,
  mergeStudyStates,
  readStudyOwner,
  studyStateAddsData,
  writeStudyOwner,
} from '@/lib/studyMerge';
import { useAuthStore } from '@/store/useAuthStore';
import { useHistoryStore } from '@/store/useHistoryStore';
import { useRecallStore } from '@/store/useRecallStore';
import { useStudioStore } from '@/store/useStudioStore';
import type { StudyStatePayload } from '@/types/history';

const DEBOUNCE_MS = 1500;
/** A failed first merge (offline / API waking) retries on this cadence. */
const MERGE_RETRY_MS = 15_000;

/** True once this tab has held a session — so a later sign-out knows to wipe the device copy. */
let hadSession = false;
/** Whose study data is currently on the device, so an account switch wipes it first. */
let deviceUserId: string | null = null;

const snapshot = (): StudyStatePayload => {
  const studio = useStudioStore.getState();
  const recall = useRecallStore.getState();
  return {
    cardRatings: studio.cardRatings,
    mcqAnswers: studio.mcqAnswers,
    mcqCorrect: studio.mcqCorrect,
    openedModules: studio.openedModules,
    lastModuleByTrack: studio.lastModuleByTrack,
    savedPearls: recall.pearls.map((pearl) => ({
      ...pearl,
      text: pearl.text.slice(0, 8000),
      query: pearl.query.slice(0, 1000),
    })),
  };
};

const applyToStores = (state: StudyStatePayload): void => {
  useStudioStore.setState({
    cardRatings: state.cardRatings,
    mcqAnswers: state.mcqAnswers,
    mcqCorrect: state.mcqCorrect ?? {},
    openedModules: state.openedModules,
    lastModuleByTrack: state.lastModuleByTrack,
  });
  useRecallStore.setState({ pearls: state.savedPearls });
};

/** Wipes the device copy so the next account on a shared device never inherits it. */
const clearLocalStudy = (): void => {
  useStudioStore.setState({ cardRatings: {}, mcqAnswers: {}, mcqCorrect: {}, openedModules: {}, lastModuleByTrack: {} });
  useRecallStore.setState({ pearls: [] });
};

/**
 * Keeps the signed-in student's study history in the database.
 *  1. On sign-in (or app start with a restored session): one `merge` sync —
 *     guest work done before signing up is unioned into the account (never
 *     overwritten), and account history is restored. The device-ownership
 *     marker (see `lib/studyMerge`) makes that guest merge happen exactly
 *     once, into the first account only: if the local copy belongs to a
 *     different account (shared browser, tab closed while signed in), it is
 *     wiped before syncing instead of leaking into the new account.
 *  2. Afterwards: any change to the study stores is pushed (debounced) as
 *     `replace`. Changes made while the first merge is in flight are unioned
 *     back in locally and pushed right after, so they are never clobbered.
 *  3. On sign-out: the local copy is cleared and ownership resets to guest
 *     (the data lives safely in the account; new guest work starts clean).
 * Offline failures never interrupt studying; a failed merge retries every
 * 15s and on reconnect, and `replace` pushes are held until the merge has
 * succeeded so a guest-only snapshot can never overwrite account history.
 *
 * The effect keys on the user id, not the access token: tokens rotate on every
 * refresh and must not re-run the merge. Each push fetches a fresh token via
 * `ensureFreshToken`, and a 401 forces one refresh + one retry before giving
 * up — the student is only signed out when the refresh itself is rejected.
 */
export function useHistorySync(): void {
  const userId = useAuthStore((state) => state.user?.id ?? null);

  useEffect(() => {
    const { setSnapshot, setStatus, clear } = useHistoryStore.getState();

    if (!userId) {
      if (hadSession) {
        hadSession = false;
        deviceUserId = null;
        clearLocalStudy();
        writeStudyOwner(GUEST_OWNER);
        clear();
      }
      return undefined;
    }
    if ((deviceUserId && deviceUserId !== userId) || decideLocalDataAction(readStudyOwner(), userId) === 'clear-other') {
      clearLocalStudy();
    }
    deviceUserId = userId;
    hadSession = true;

    let cancelled = false;
    let timer: number | undefined;
    let retryTimer: number | undefined;
    let ready = false;
    let pushing = false;
    let dirtyWhilePushing = false;

    const schedule = (): void => {
      if (!ready) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void push('replace'), DEBOUNCE_MS);
    };

    const push = async (mode: 'merge' | 'replace'): Promise<void> => {
      if (pushing) {
        dirtyWhilePushing = true;
        return;
      }
      pushing = true;
      setStatus('syncing');
      try {
        let token = await useAuthStore.getState().ensureFreshToken();
        if (cancelled) return;
        if (!token) {
          /* No usable token (offline refresh, or session ended and was cleared). */
          if (useAuthStore.getState().user) {
            setStatus('offline');
            if (mode === 'merge') scheduleMergeRetry();
          }
          return;
        }

        let payload;
        try {
          payload = await syncHistory(token, mode, snapshot());
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 401) throw error;
          /* Access token rejected — force one refresh and retry exactly once. */
          token = await useAuthStore.getState().ensureFreshToken(true);
          if (cancelled) return;
          if (!token) {
            if (useAuthStore.getState().user) {
              setStatus('offline');
              if (mode === 'merge') scheduleMergeRetry();
            }
            return;
          }
          payload = await syncHistory(token, mode, snapshot());
        }
        if (cancelled) return;
        if (mode === 'merge') {
          /* Union in anything recorded while the merge was in flight, then
             push it — applying the server state verbatim would clobber it. */
          const localNow = snapshot();
          applyToStores(mergeStudyStates(localNow, payload.state));
          /* Guest work has now merged into this account exactly once. */
          writeStudyOwner(userId);
          ready = true;
          if (studyStateAddsData(localNow, payload.state)) schedule();
        }
        setSnapshot(payload.stats, payload.recentEvents);
        setStatus('synced');
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          /* Still rejected after a forced refresh — the session is truly over. */
          void useAuthStore.getState().signOut();
          return;
        }
        setStatus('offline');
        if (mode === 'merge') scheduleMergeRetry();
      } finally {
        pushing = false;
        if (!cancelled && dirtyWhilePushing) {
          dirtyWhilePushing = false;
          schedule();
        }
      }
    };

    const scheduleMergeRetry = (): void => {
      window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => {
        if (!cancelled && !ready) void push('merge');
      }, MERGE_RETRY_MS);
    };

    const onOnline = (): void => {
      if (!ready) void push('merge');
      else schedule();
    };
    window.addEventListener('online', onOnline);

    void push('merge');

    const unsubscribeStudio = useStudioStore.subscribe(schedule);
    const unsubscribeRecall = useRecallStore.subscribe((state, previous) => {
      if (state.pearls !== previous.pearls) schedule();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearTimeout(retryTimer);
      window.removeEventListener('online', onOnline);
      unsubscribeStudio();
      unsubscribeRecall();
    };
  }, [userId]);
}
