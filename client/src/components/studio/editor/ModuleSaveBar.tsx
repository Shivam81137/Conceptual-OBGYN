import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, RefreshCw, RotateCcw, Save, Undo2, X } from 'lucide-react';
import type { ContentEditStatus } from '@/store/useContentEditStore';
import { cn } from '@/lib/utils';

/**
 * The one control surface a doctor uses after opening edit mode.
 *
 * It states what will happen to the draft, offers the two safe exits (discard
 * the local changes, or restore the published text) and never lets a save run
 * twice. The bar is fixed because editing notes can be metres long; the page
 * reserves bottom padding for it.
 */

export interface ModuleSaveBarProps {
  dirty: boolean;
  status: ContentEditStatus;
  error: string | null;
  /** A 409: Retry would only fail again until the latest text is loaded. */
  conflict: boolean;
  onSave: () => void;
  onReloadLatest: () => void;
  onDiscard: () => void;
  onRevert: () => void;
  onExit: () => void;
}

const IDLE_CLEAN = 'All changes saved · keep editing or exit';
const IDLE_DIRTY = 'Unsaved changes · kept on this device if you leave';

export function ModuleSaveBar({
  dirty,
  status,
  error,
  conflict,
  onSave,
  onReloadLatest,
  onDiscard,
  onRevert,
  onExit,
}: ModuleSaveBarProps): JSX.Element {
  const [confirmingRevert, setConfirmingRevert] = useState(false);
  const [savedVisible, setSavedVisible] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const saving = status === 'saving';

  /* Publish the real bar height (including the error state and any safe-area
     inset) so the page reserves enough bottom padding for it. */
  useEffect(() => {
    const element = barRef.current;
    if (!element) return undefined;
    const publish = (): void => {
      const height = Math.ceil(element.getBoundingClientRect().height);
      document.documentElement.style.setProperty('--module-save-bar-height', `${height}px`);
    };
    publish();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(publish);
    observer.observe(element);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--module-save-bar-height');
    };
  }, []);

  /* "Saved just now" is a moment, not a permanent state. */
  useEffect(() => {
    if (status !== 'saved') {
      setSavedVisible(false);
      return undefined;
    }
    setSavedVisible(true);
    const timer = window.setTimeout(() => setSavedVisible(false), 4000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const statusText = ((): { tone: 'error' | 'saving' | 'dirty' | 'saved' | 'muted'; text: string } => {
    if (status === 'error') {
      return { tone: 'error', text: error ?? 'The save failed. Your edits are still here.' };
    }
    if (saving) return { tone: 'saving', text: 'Saving…' };
    if (savedVisible && !dirty) return { tone: 'saved', text: 'Saved just now' };
    if (dirty) return { tone: 'dirty', text: IDLE_DIRTY };
    return { tone: 'muted', text: IDLE_CLEAN };
  })();

  const finishRevert = (): void => {
    setConfirmingRevert(false);
    onRevert();
  };

  return (
    <div
      ref={barRef}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-900/[0.08] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-20px_rgba(15,23,42,0.35)] backdrop-blur-xl dark:border-white/[0.1] dark:bg-slate-950/95"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:px-6">
        <p
          role="status"
          aria-live="polite"
          className={cn(
            'min-w-0 flex-1 text-[10.5px] font-medium leading-snug',
            statusText.tone === 'error' && 'text-rose-600 dark:text-rose-300',
            statusText.tone === 'saving' && 'text-slate-500 dark:text-slate-400',
            statusText.tone === 'dirty' && 'text-amber-700 dark:text-amber-300',
            statusText.tone === 'saved' && 'text-emerald-700 dark:text-emerald-300',
            statusText.tone === 'muted' && 'text-slate-500 dark:text-slate-400',
          )}
        >
          {statusText.tone === 'saved' ? (
            <span className="inline-flex items-center gap-1">
              <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
              {statusText.text}
            </span>
          ) : statusText.tone === 'saving' ? (
            <span className="inline-flex items-center gap-1">
              <Loader2 className="h-3 w-3 animate-spin" strokeWidth={2.2} aria-hidden="true" />
              {statusText.text}
            </span>
          ) : (
            statusText.text
          )}
        </p>

        {confirmingRevert ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="mr-1 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200">
              Revert every edit to the published text?
            </span>
            <button
              type="button"
              onClick={finishRevert}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[10.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-500/15 dark:border-rose-400/30 dark:text-rose-300"
            >
              Yes, revert
            </button>
            <button
              type="button"
              onClick={() => setConfirmingRevert(false)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-900/[0.1] bg-white/70 px-3 py-1.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:text-slate-900 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-white"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {status === 'error' ? (
              <button
                type="button"
                onClick={conflict ? onReloadLatest : onSave}
                disabled={saving}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[10.5px] font-semibold text-rose-700 transition-colors hover:bg-rose-500/15 dark:border-rose-400/30 dark:text-rose-300"
              >
                {conflict ? (
                  <RefreshCw className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <RotateCcw className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
                )}
                {conflict ? 'Load latest' : 'Retry'}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setConfirmingRevert(true)}
              disabled={saving || conflict}
              title="Restore the original published text for this module"
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-900/[0.1] bg-white/70 px-3 py-1.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-white"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
              Revert
            </button>

            <button
              type="button"
              onClick={onExit}
              disabled={saving}
              title="Exit edit mode"
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-900/[0.1] bg-white/70 px-3 py-1.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-white"
            >
              <X className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
              Exit
            </button>

            <button
              type="button"
              onClick={onDiscard}
              disabled={!dirty || saving}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-900/[0.1] bg-white/70 px-3 py-1.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-300 dark:hover:text-white"
            >
              <Undo2 className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
              Discard
            </button>

            <button
              type="button"
              onClick={onSave}
              disabled={!dirty || saving || conflict}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-r from-indigo-500 to-rose-500 px-3.5 py-1.5 text-[10.5px] font-semibold text-white shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Save className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
