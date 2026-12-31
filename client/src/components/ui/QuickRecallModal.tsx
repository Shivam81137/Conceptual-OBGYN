import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  BookOpen,
  CornerDownLeft,
  FileText,
  Layers,
  ListChecks,
  Loader2,
  Search,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useRecallStore, type SavedPearl } from '@/store/useRecallStore';
import { navigate } from '@/lib/router';
import { withFilterTween } from '@/lib/motion';
import {
  buildSnippet,
  matchesSearchText,
  normalizeSearchText,
  rankSearchEntries,
  searchClosestEntries,
  searchEntryHref,
  type SearchEntry,
  type SearchEntryKind,
  type SearchResult,
} from '@/lib/search';
import {
  getBaseSearchEntries,
  loadSectionSearchEntries,
  peekSectionSearchEntries,
} from '@/lib/searchCorpus';

interface QuickTopic {
  label: string;
  hint: string;
  query: string;
}

/** Idle-state starter searches — clicking one fills the query and shows live matches. */
const QUICK_TOPICS: readonly QuickTopic[] = [
  { label: 'Magnesium sulfate', hint: 'FGR neuroprotection · antenatal protocols', query: 'magnesium sulfate' },
  { label: 'IgG avidity', hint: 'TORCH serology · timing recent infection', query: 'IgG avidity' },
  { label: 'Placenta accreta spectrum', hint: 'PAS diagnosis · surgical planning', query: 'placenta accreta spectrum' },
  { label: 'HPV screening', hint: 'Cervical screening · HSIL follow-up', query: 'HPV screening' },
];

const KIND_META: Record<SearchEntryKind, { label: string; icon: LucideIcon }> = {
  module: { label: 'Module', icon: BookOpen },
  section: { label: 'Notes', icon: FileText },
  pearls: { label: 'Pearls', icon: Bookmark },
  flashcard: { label: 'Flashcard', icon: Layers },
  mcq: { label: 'MCQ', icon: ListChecks },
};

type SelectableItem =
  | { type: 'entry'; result: SearchResult }
  | { type: 'pearl'; pearl: SavedPearl }
  | { type: 'suggestion'; suggestion: QuickTopic };

interface ResultGroup {
  key: string;
  label: string;
  items: SelectableItem[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightedText({ text, tokens }: { text: string; tokens: readonly string[] }): JSX.Element {
  if (tokens.length === 0) return <>{text}</>;
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark
            key={index}
            className="rounded bg-amber-300/60 px-0.5 text-inherit dark:bg-amber-400/30"
          >
            {part}
          </mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

/**
 * QuickRecallModal
 * ---------------------------------------------------------------------------
 * Google Spotlight-style ⌘K palette. Opens from the navbar pill, the landing
 * hero search bar, or Cmd/Ctrl + K. It searches the complete Revision Studio
 * corpus — all 41 PG modules, their 11 finalized note sections (tables,
 * alerts and flowcharts included), golden rules/traps, flashcards, MCQs — plus
 * every pearl saved in the Offline Vault. Selecting a result deep-links to the
 * module and, when applicable, scrolls to the matched section or opens the
 * flashcards tab. Escape is captured before the page shortcuts so closing the
 * palette never navigates away.
 */
export function QuickRecallModal(): JSX.Element {
  const open = useAppStore((state) => state.commandOpen);
  const setOpen = useAppStore((state) => state.setCommandOpen);
  const pearls = useRecallStore((state) => state.pearls);
  const removePearl = useRecallStore((state) => state.removePearl);
  const setRevealPearl = useRecallStore((state) => state.setRevealPearl);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const baseEntries = useMemo(() => getBaseSearchEntries(), []);
  const [sectionEntries, setSectionEntries] = useState<SearchEntry[]>(
    () => peekSectionSearchEntries() ?? [],
  );
  const [indexStatus, setIndexStatus] = useState<'idle' | 'loading' | 'ready' | 'partial'>(
    () => (peekSectionSearchEntries() ? 'ready' : 'idle'),
  );

  /* Global ⌘K / Ctrl+K toggle. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        const state = useAppStore.getState();
        state.setCommandOpen(!state.commandOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /* While open: Escape closes first (captured), query resets, body scroll locks. */
  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setSelectedIndex(0);
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      document.body.style.overflow = previousOverflow;
    };
  }, [open, setOpen]);

  /* Load the finalized note sections once per session; base entries are already
     searchable while the chunks stream in. */
  useEffect(() => {
    if (!open) return undefined;
    const cached = peekSectionSearchEntries();
    if (cached) {
      setSectionEntries(cached);
      setIndexStatus('ready');
      return undefined;
    }
    let alive = true;
    setIndexStatus('loading');
    loadSectionSearchEntries()
      .then((result) => {
        if (!alive) return;
        setSectionEntries(result.entries);
        setIndexStatus(result.failed > 0 ? 'partial' : 'ready');
      })
      .catch((error: unknown) => {
        console.error('Failed to build the full module search index', error);
        if (alive) setIndexStatus('partial');
      });
    return () => {
      alive = false;
    };
  }, [open]);

  const allEntries = useMemo(
    () => (sectionEntries.length > 0 ? [...sectionEntries, ...baseEntries] : baseEntries),
    [sectionEntries, baseEntries],
  );

  const deferredQuery = useDeferredValue(query);
  const queryNorm = normalizeSearchText(deferredQuery);

  useEffect(() => {
    setSelectedIndex(0);
  }, [deferredQuery, open]);

  const ranked = useMemo(
    () => (queryNorm ? rankSearchEntries(allEntries, deferredQuery) : []),
    [allEntries, deferredQuery, queryNorm],
  );

  /* Only pay for spelling repair / partial matching when exact search is empty. */
  const closest = useMemo(
    () =>
      queryNorm && ranked.length === 0 ? searchClosestEntries(allEntries, deferredQuery) : null,
    [allEntries, deferredQuery, queryNorm, ranked.length],
  );
  const showingClosest =
    queryNorm.length > 0 && ranked.length === 0 && (closest?.results.length ?? 0) > 0;
  const closestCorrection = showingClosest ? (closest?.correctedQuery ?? null) : null;

  const highlightTokens = useMemo(() => {
    if (!queryNorm) return [];
    const highlightSource = closestCorrection ?? deferredQuery;
    return [...new Set(normalizeSearchText(highlightSource).split(' ').filter(Boolean))].sort(
      (a, b) => b.length - a.length,
    );
  }, [queryNorm, closestCorrection, deferredQuery]);

  const resultPool = useMemo<SearchResult[]>(() => {
    if (ranked.length > 0) {
      return ranked.map(({ entry, score }) => ({
        entry,
        score,
        snippet: buildSnippet(entry.body, deferredQuery),
      }));
    }
    return closest?.results ?? [];
  }, [ranked, closest, deferredQuery]);

  const noteResults = useMemo<SearchResult[]>(
    () =>
      resultPool
        .filter(({ entry }) => entry.kind === 'module' || entry.kind === 'section' || entry.kind === 'pearls')
        .slice(0, 8),
    [resultPool],
  );

  const cardResults = useMemo<SearchResult[]>(
    () =>
      resultPool
        .filter(({ entry }) => entry.kind === 'flashcard' || entry.kind === 'mcq')
        .slice(0, 4),
    [resultPool],
  );

  const savedMatches = useMemo(() => {
    if (!queryNorm) return pearls.slice(0, 6);
    return pearls
      .filter((pearl) =>
        matchesSearchText([pearl.text, pearl.query, pearl.sourceTag ?? ''].join(' '), deferredQuery),
      )
      .slice(0, 4);
  }, [pearls, queryNorm, deferredQuery]);

  const groups = useMemo<ResultGroup[]>(() => {
    if (!queryNorm) {
      const idleGroups: ResultGroup[] = [];
      if (savedMatches.length > 0) {
        idleGroups.push({
          key: 'saved',
          label: `Offline Vault · ${savedMatches.length}`,
          items: savedMatches.map((pearl) => ({ type: 'pearl', pearl })),
        });
      }
      idleGroups.push({
        key: 'topics',
        label: 'Quick topics',
        items: QUICK_TOPICS.map((suggestion) => ({ type: 'suggestion', suggestion })),
      });
      return idleGroups;
    }

    const resultGroups: ResultGroup[] = [];
    if (noteResults.length > 0) {
      resultGroups.push({
        key: 'notes',
        label: showingClosest
          ? `Closest matches · modules & notes · ${noteResults.length}`
          : `Modules & notes · ${noteResults.length}`,
        items: noteResults.map((result) => ({ type: 'entry', result })),
      });
    }
    if (cardResults.length > 0) {
      resultGroups.push({
        key: 'cards',
        label: showingClosest
          ? `Closest matches · flashcards & MCQs · ${cardResults.length}`
          : `Flashcards & MCQs · ${cardResults.length}`,
        items: cardResults.map((result) => ({ type: 'entry', result })),
      });
    }
    if (savedMatches.length > 0) {
      resultGroups.push({
        key: 'saved',
        label: `Saved pearls · ${savedMatches.length}`,
        items: savedMatches.map((pearl) => ({ type: 'pearl', pearl })),
      });
    }
    return resultGroups;
  }, [queryNorm, savedMatches, noteResults, cardResults, showingClosest]);

  const indexedGroups = useMemo(() => {
    let index = 0;
    return groups.map((group) => ({
      ...group,
      items: group.items.map((item) => ({ item, index: index++ })),
    }));
  }, [groups]);

  const selectableItems = useMemo(
    () => indexedGroups.flatMap((group) => group.items.map((item) => item.item)),
    [indexedGroups],
  );
  const safeIndex =
    selectableItems.length === 0 ? -1 : Math.min(selectedIndex, selectableItems.length - 1);

  const sectionCount = useMemo(
    () => allEntries.reduce((count, entry) => (entry.kind === 'section' ? count + 1 : count), 0),
    [allEntries],
  );
  const cardCount = useMemo(
    () =>
      allEntries.reduce(
        (count, entry) =>
          entry.kind === 'flashcard' || entry.kind === 'mcq' ? count + 1 : count,
        0,
      ),
    [allEntries],
  );

  const focusInput = (): void => {
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const activate = (item: SelectableItem | undefined): void => {
    if (!item) return;
    if (item.type === 'suggestion') {
      setQuery(item.suggestion.query);
      setSelectedIndex(0);
      focusInput();
      return;
    }
    setOpen(false);
    if (item.type === 'pearl') {
      /* Hand the pearl to the studio card, which expands it in the glass drawer. */
      setRevealPearl(item.pearl);
      navigate('/');
      return;
    }
    navigate(searchEntryHref(item.result.entry));
  };

  const onDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null;
    if (!target || target.tagName !== 'INPUT') return;
    if (selectableItems.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((safeIndex + 1) % selectableItems.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((safeIndex - 1 + selectableItems.length) % selectableItems.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      activate(selectableItems[safeIndex]);
    }
  };

  const loadingNotes = indexStatus === 'loading';
  const footerText = queryNorm
    ? `${showingClosest ? 'Closest matches · ' : ''}${selectableItems.length} result${
        selectableItems.length === 1 ? '' : 's'
      }${loadingNotes ? ' · loading notes…' : indexStatus === 'partial' ? ' · some notes unavailable' : ''}`
    : loadingNotes
      ? 'Indexing all 41 modules…'
      : indexStatus === 'partial'
        ? `${sectionCount} sections · ${pearls.length} saved · some notes unavailable`
        : sectionCount > 0
          ? `${sectionCount} sections · ${cardCount} cards & MCQs · ${pearls.length} saved`
          : `${pearls.length} saved`;

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[10vh] sm:px-4 sm:pt-[14vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-slate-900/20 backdrop-blur-sm dark:bg-black/40"
            onClick={() => setOpen(false)}
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search modules, notes and saved pearls"
            initial={{ opacity: 0, y: 10, scale: 0.98, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={withFilterTween({ type: 'spring', stiffness: 260, damping: 24 })}
            className="glass-capsule relative flex max-h-[calc(100dvh_-_2rem)] w-full max-w-xl flex-col rounded-3xl p-2"
            onKeyDown={onDialogKeyDown}
          >
            <div className="flex shrink-0 items-center gap-2.5 px-3 pb-2 pt-2.5">
              <svg className="h-4 w-4 shrink-0 text-[#4285F4]" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" />
              </svg>
              <input
                ref={inputRef}
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search all topics, notes, cards & MCQs…"
                aria-label="Search all topics and module contents"
                aria-controls="search-results"
                aria-activedescendant={safeIndex >= 0 ? `search-option-${safeIndex}` : undefined}
                className="h-8 w-full flex-1 bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-400 sm:text-sm dark:text-slate-100"
              />
              {loadingNotes ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-400" aria-hidden="true" />
              ) : null}
              <kbd className="kbd">ESC</kbd>
            </div>

            <div className="mx-2 h-px shrink-0 bg-white/70 dark:bg-white/10" />

            {showingClosest ? (
              <div
                role="status"
                aria-live="polite"
                className="mx-2 mt-2 flex shrink-0 items-start gap-2 rounded-2xl border border-amber-300/50 bg-amber-50/75 px-3 py-2 text-[11.5px] leading-snug text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-100"
              >
                <Search
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>
                  No exact match — showing closest matches
                  {closestCorrection ? (
                    <>
                      {' '}for{' '}
                      <button
                        type="button"
                        onClick={() => {
                          if (!closestCorrection) return;
                          setQuery(closestCorrection);
                          setSelectedIndex(0);
                          focusInput();
                        }}
                        title="Search this corrected term"
                        className="font-semibold underline decoration-amber-500/70 decoration-dotted underline-offset-2 hover:text-amber-950 dark:hover:text-amber-50"
                      >
                        “{closestCorrection}”
                      </button>
                      .
                    </>
                  ) : (
                    '.'
                  )}
                </span>
              </div>
            ) : null}

            <ul
              id="search-results"
              role="listbox"
              aria-label="Search results"
              className="max-h-[clamp(220px,calc(100dvh_-_14rem),430px)] min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
            >
              {indexedGroups.map((group) => (
                <Fragment key={group.key}>
                  <li
                    role="presentation"
                    aria-hidden="true"
                    className="flex items-center gap-1.5 px-3 pb-1 pt-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500"
                  >
                    {group.key === 'saved' ? <Bookmark className="h-3 w-3" strokeWidth={2} /> : null}
                    {group.label}
                  </li>
                  {group.items.map(({ item, index }) => {
                    const active = index === safeIndex;
                    const optionId = `search-option-${index}`;
                    if (item.type === 'pearl') {
                      const pearl = item.pearl;
                      return (
                        <li key={`pearl:${pearl.id}`} role="presentation">
                          <div
                            onMouseEnter={() => setSelectedIndex(index)}
                            className={`group flex w-full items-center gap-2.5 rounded-2xl px-3 py-2.5 transition-colors duration-150 ${
                              active
                                ? 'bg-white/75 ring-1 ring-inset ring-[#4285F4]/25 dark:bg-white/[0.08] dark:ring-[#8AB4F8]/30'
                                : 'hover:bg-white/70 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <button
                              type="button"
                              id={optionId}
                              role="option"
                              aria-selected={active}
                              onClick={() => activate(item)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                                {pearl.query || pearl.text}
                              </span>
                              <span className="block truncate text-xs text-slate-400">{pearl.text}</span>
                            </button>
                            <span className="chip-glass shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {pearl.track === 'NEET_UG' ? 'UG' : 'PG'}
                            </span>
                            <button
                              type="button"
                              aria-label="Remove saved pearl"
                              onClick={() => removePearl(pearl.id)}
                              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-slate-300 transition-colors duration-150 hover:bg-rose-500/10 hover:text-rose-500 dark:text-slate-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    }

                    if (item.type === 'suggestion') {
                      const suggestion = item.suggestion;
                      return (
                        <li key={`topic:${suggestion.label}`} role="presentation">
                          <button
                            type="button"
                            id={optionId}
                            role="option"
                            aria-selected={active}
                            onMouseEnter={() => setSelectedIndex(index)}
                            onClick={() => activate(item)}
                            className={`flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors duration-150 ${
                              active
                                ? 'bg-white/75 ring-1 ring-inset ring-[#4285F4]/25 dark:bg-white/[0.08] dark:ring-[#8AB4F8]/30'
                                : 'hover:bg-white/70 dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                                {suggestion.label}
                              </span>
                              <span className="block truncate text-xs text-slate-400">{suggestion.hint}</span>
                            </span>
                            <span className="chip-glass inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              <Search className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                              search
                            </span>
                          </button>
                        </li>
                      );
                    }

                    const { entry, snippet } = item.result;
                    const meta = KIND_META[entry.kind];
                    const KindIcon = meta.icon;
                    return (
                      <li key={`entry:${entry.id}:${index}`} role="presentation">
                        <button
                          type="button"
                          id={optionId}
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setSelectedIndex(index)}
                          onClick={() => activate(item)}
                          className={`flex w-full items-start gap-2.5 rounded-2xl px-3 py-2.5 text-left transition-colors duration-150 ${
                            active
                              ? 'bg-white/75 ring-1 ring-inset ring-[#4285F4]/25 dark:bg-white/[0.08] dark:ring-[#8AB4F8]/30'
                              : 'hover:bg-white/70 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-xl border border-slate-900/[0.06] bg-white/70 text-[9px] font-bold tabular-nums text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-slate-300">
                            {entry.moduleNumber}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="truncate font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                                {entry.context}
                              </span>
                              <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-900/[0.06] bg-white/70 px-1.5 py-px text-[9px] font-semibold text-slate-500 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-slate-400">
                                <KindIcon className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                                {meta.label}
                              </span>
                            </span>
                            <span className="mt-0.5 block line-clamp-1 text-[13px] font-semibold leading-snug text-slate-800 dark:text-slate-100">
                              <HighlightedText text={entry.title} tokens={highlightTokens} />
                            </span>
                            <span className="mt-0.5 block line-clamp-2 text-[11.5px] leading-[1.5] text-slate-500 dark:text-slate-400">
                              <HighlightedText text={snippet} tokens={highlightTokens} />
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </Fragment>
              ))}

              {indexedGroups.length === 0 ? (
                <li role="presentation" className="px-3 py-6 text-center text-sm text-slate-400">
                  {loadingNotes ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      Loading all 41 module notes…
                    </span>
                  ) : (
                    'No exact or close match across all 41 modules — try another term.'
                  )}
                </li>
              ) : null}
            </ul>

            <div className="flex shrink-0 items-center justify-between gap-3 px-4 pb-2 pt-0.5 font-mono text-[10px] text-slate-400">
              <span className="inline-flex shrink-0 items-center gap-1">
                <CornerDownLeft className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                ↑↓ select · ↵ open
              </span>
              <span className="truncate text-right">{footerText}</span>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export default QuickRecallModal;
