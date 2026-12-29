import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  Clock3,
  Flame,
  GraduationCap,
  Layers,
  Pencil,
  Search,
  Signal,
  Stethoscope,
  Trophy,
  X,
} from 'lucide-react';
import { Navbar } from '@/components/landing/Navbar';
import { ConceptNotes } from '@/components/studio/ConceptNotes';
import { VisualConceptNotes } from '@/components/studio/VisualConceptNotes';
import { FlashcardDeck } from '@/components/studio/FlashcardDeck';
import { McqRail } from '@/components/studio/McqRail';
import { ProgressRing } from '@/components/studio/StudioBits';
import { EditorProvider } from '@/components/studio/editor/EditorContext';
import { ModuleDetailsEditor } from '@/components/studio/editor/ModuleDetailsEditor';
import { ModuleSaveBar } from '@/components/studio/editor/ModuleSaveBar';
import { ApiError } from '@/api/client';
import { fetchModuleOverride, revertModuleOverride, saveModuleOverride } from '@/api/content';
import { contentIndexKey, contentModuleKey, useContentIndex, useContentModule } from '@/api/useContentOverrides';
import { useStudioModules } from '@/api/useStudioModules';
import { useAppStore } from '@/store/useAppStore';
import { overridesEqual, selectIsDirty, useContentEditStore } from '@/store/useContentEditStore';
import { useRecallStore } from '@/store/useRecallStore';
import { useStudioStore } from '@/store/useStudioStore';
import { usePrefersReducedMotion } from '@/hooks/useEnvironment';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { writeModuleCache } from '@/lib/contentCache';
import { applyIndexEntry, applyModuleOverride } from '@/lib/contentOverrides';
import { clearDraft, readDraft, saveDraft } from '@/lib/editDraftCache';
import { consumeEditParam, isEditUnlocked } from '@/lib/editMode';
import { navigate, useLocation } from '@/lib/router';
import { cn } from '@/lib/utils';
import {
  STUDIO_TRACK_THEME,
  studioModuleKey,
  type StudioModule,
  type StudioTabId,
  type StudioTrackTheme,
} from '@/data/studio';
import { overviewForModule } from '@/data/studio/moduleOverviews';
import { extraPracticeCounts, fetchPracticeBank, type PracticeBank } from '@/data/studio/practiceBank';
import type { TrackId } from '@/types/tracks';
import { moduleOverrideSchema } from '@/types/content';
import type { ZodIssue } from 'zod';

const TABS: readonly { id: StudioTabId; label: string; short: string; icon: typeof BookOpen }[] = [
  { id: 'notes', label: 'Visual Concept Notes', short: 'Notes', icon: BookOpen },
  { id: 'simulator', label: 'Interactive Clinical Simulator', short: 'Simulator', icon: Activity },
  { id: 'flashcards', label: 'Flashcards & Rapid MCQs', short: 'Cards & MCQs', icon: Layers },
];

/** PG clinical vaults ship notes + active recall only — no simulator tab. */
const PG_TABS: readonly { id: StudioTabId; label: string; short: string; icon: typeof BookOpen }[] = TABS.filter(
  (entry) => entry.id !== 'simulator',
);

function tabsFor(trackId: TrackId): readonly { id: StudioTabId; label: string; short: string; icon: typeof BookOpen }[] {
  return trackId === 'NEET_PG' ? PG_TABS : TABS;
}

const FIELD_LABELS: Record<string, string> = {
  title: 'Title',
  shortTitle: 'Short title',
  summary: 'Summary',
  tagline: 'Tagline',
  weightage: 'Weightage',
  sourceTag: 'Source tag',
  notes: 'Notes',
  flashcards: 'Flashcards',
  mcqs: 'MCQs',
  heading: 'Heading',
  intro: 'Intro',
  bullets: 'Bullets',
  flow: 'Flow',
  pearls: 'Pearls',
  trap: 'Trap',
  traps: 'Traps',
  table: 'Table',
  code: 'Code',
  front: 'Front',
  back: 'Back',
  stem: 'Question',
  options: 'Options',
  answerIndex: 'Answer',
  explanation: 'Explanation',
  label: 'Label',
  source: 'Source',
};

/** "Notes › hbv-framework › Heading can't be empty" — a locatable 422. */
function describeValidationIssue(issue: ZodIssue): string {
  const where = issue.path
    .map((segment) =>
      typeof segment === 'number' ? `#${segment + 1}` : (FIELD_LABELS[segment] ?? segment),
    )
    .join(' › ');
  const problem =
    issue.code === 'too_small'
      ? "can't be empty"
      : issue.code === 'too_big'
        ? 'is too long'
        : issue.message;
  return where ? `${where} ${problem}` : problem;
}

export interface TrackModuleDirectoryPageProps {
  trackId: TrackId;
}

function Highlight({ text, term }: { text: string; term: string }): JSX.Element {
  const trimmed = term.trim();
  if (trimmed.length === 0) return <>{text}</>;
  const index = text.toLowerCase().indexOf(trimmed.toLowerCase());
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded bg-amber-300/60 px-0.5 text-inherit dark:bg-amber-400/30">
        {text.slice(index, index + trimmed.length)}
      </mark>
      {text.slice(index + trimmed.length)}
    </>
  );
}

function moduleHaystack(module: StudioModule): string {
  const noteText = module.notes.flatMap((section) => [
    section.heading,
    section.intro ?? '',
    ...(section.bullets ?? []),
    ...(section.flow ?? []),
    ...(section.pearls ?? []),
    section.trap?.title ?? '',
    section.trap?.body ?? '',
    ...(section.diagram ?? []).flatMap((diagram) => [diagram.title, diagram.caption ?? '']),
    ...(section.table?.head ?? []),
    ...(section.table?.rows.flat() ?? []),
  ]);
  const cardText = module.flashcards.flatMap((card) => [card.front, card.back]);
  const mcqText = module.mcqs.flatMap((mcq) => [mcq.stem, ...mcq.options, mcq.explanation]);
  return [
    module.title,
    module.shortTitle,
    module.summary,
    module.tagline ?? '',
    module.weightage,
    module.sourceTag,
    ...module.tags,
    ...noteText,
    ...cardText,
    ...mcqText,
  ]
    .join(' ')
    .toLowerCase();
}

/*
 * Search haystacks join every note, card and MCQ of a module — far too much
 * string work to redo on each keystroke. Cache per module object (WeakMap,
 * so edited/replaced modules are naturally re-indexed) and build lazily on
 * the first search only.
 */
const haystackCache = new WeakMap<StudioModule, string>();

function cachedHaystack(module: StudioModule): string {
  let haystack = haystackCache.get(module);
  if (haystack === undefined) {
    haystack = moduleHaystack(module);
    haystackCache.set(module, haystack);
  }
  return haystack;
}

function moduleNumberOf(modules: readonly StudioModule[], moduleId: string): string {
  return String(modules.findIndex((entry) => entry.id === moduleId) + 1).padStart(2, '0');
}

/** Topic pills never include the weightage badge copy. */
function topicTagsFor(module: StudioModule): readonly string[] {
  return module.tags.filter((tag) => !/yield/i.test(tag));
}

interface ModuleRowProps {
  module: StudioModule;
  number: string;
  percent: number;
  searchTerm: string;
  theme: StudioTrackTheme;
  isPg: boolean;
  index: number;
  onOpen: (moduleId: string) => void;
}

/**
 * One directory row. Memoized so background syncs and unrelated state
 * changes never re-render the whole 40-module list; the entrance stagger
 * only ever plays for the first screenful.
 */
const ModuleRow = memo(function ModuleRow({
  module,
  number,
  percent,
  searchTerm,
  theme,
  isPg,
  index,
  onOpen,
}: ModuleRowProps): JSX.Element {
  const tags = isPg ? topicTagsFor(module).slice(0, 3) : [];
  return (
    <article
      className={cn(
        'module-row-in group relative overflow-hidden rounded-2xl border bg-white dark:bg-slate-950/50',
        isPg
          ? 'pg-row border-indigo-950/[0.09] dark:border-indigo-200/[0.12]'
          : 'border-slate-200/70 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-white/10 dark:hover:border-white/20',
      )}
      style={{ animationDelay: `${Math.min(index, 6) * 35}ms` }}
    >
      <button
        type="button"
        onClick={() => onOpen(module.id)}
        aria-label={`Open ${module.title}`}
        className="relative flex w-full items-start gap-4 p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600/60 sm:gap-5 sm:p-5"
      >
        {isPg ? (
          <span className="flex w-10 shrink-0 flex-col items-center pt-0.5" aria-hidden="true">
            <span className="font-serif text-[22px] leading-none text-indigo-950 dark:text-indigo-100">
              {number}
            </span>
            <span className="mt-2 h-px w-6 bg-gradient-to-r from-transparent via-[#b08d4f] to-transparent" />
          </span>
        ) : (
          <span
            className={cn(
              'grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[12px] font-bold shadow-sm',
              theme.tint,
              theme.text,
            )}
            aria-hidden="true"
          >
            {number}
          </span>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h3
              className={cn(
                'font-semibold leading-snug tracking-tight text-slate-900 dark:text-white',
                isPg ? 'text-[15px] sm:text-[16px]' : 'text-[13.5px] sm:text-[14.5px]',
              )}
            >
              <span className="sm:hidden">
                <Highlight text={module.shortTitle} term={searchTerm} />
              </span>
              <span className="hidden sm:inline">
                <Highlight text={module.title} term={searchTerm} />
              </span>
            </h3>
            {module.highYield ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#b08d4f]/35 bg-[#b08d4f]/[0.08] px-2 py-[2px] text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#7c5c22] dark:border-[#d6bc8a]/30 dark:bg-[#d6bc8a]/10 dark:text-[#e3cf9f]">
                <Flame className="h-2.5 w-2.5" strokeWidth={2.2} aria-hidden="true" />
                {module.weightage}
              </span>
            ) : null}
            {percent >= 100 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-[2px] text-[9.5px] font-semibold uppercase tracking-[0.06em] text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300">
                <Check className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />
                Completed
              </span>
            ) : percent > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2 py-[2px] text-[9.5px] font-semibold uppercase tracking-[0.06em] text-indigo-800 dark:border-indigo-300/25 dark:bg-indigo-300/10 dark:text-indigo-200">
                <span className="h-1 w-1 rounded-full bg-indigo-600 dark:bg-indigo-300" aria-hidden="true" />
                In progress
              </span>
            ) : null}
          </div>

          <p
            className={cn(
              'mt-1.5 line-clamp-2 leading-relaxed text-slate-600 dark:text-slate-300',
              isPg ? 'text-[12.5px]' : 'text-[11.5px] sm:line-clamp-1',
            )}
          >
            <Highlight text={module.tagline ?? module.summary} term={searchTerm} />
          </p>

          {tags.length > 0 ? (
            <ul className="mt-2.5 hidden flex-wrap gap-1.5 sm:flex" aria-label="Topics">
              {tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2 py-[2px] text-[10px] font-medium text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                >
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div
                className="h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
                role="progressbar"
                aria-label={`${module.shortTitle} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <div
                  className={cn(
                    'h-full rounded-full bg-gradient-to-r transition-[width] duration-500 ease-out motion-reduce:transition-none',
                    theme.gradient,
                  )}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="w-8 shrink-0 text-[10.5px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {percent}%
              </span>
            </div>
            <span className="hidden shrink-0 items-center gap-1 text-[10.5px] font-medium tabular-nums text-slate-500 dark:text-slate-400 min-[420px]:inline-flex">
              <Clock3 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              {module.durationMinutes} min
              <span aria-hidden="true">·</span>
              {module.flashcards.length + (isPg ? extraPracticeCounts(number).flashcards : 0)} cards
              <span aria-hidden="true">·</span>
              {module.mcqs.length + (isPg ? extraPracticeCounts(number).mcqs : 0)} MCQs
            </span>
          </div>
        </div>

        <span className="flex shrink-0 items-center self-center">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10.5px] font-semibold transition-colors duration-200',
              isPg
                ? 'bg-indigo-950 text-white shadow-[0_8px_16px_-10px_rgba(30,27,75,0.8)] group-hover:bg-indigo-800 dark:bg-indigo-100 dark:text-indigo-950 dark:group-hover:bg-white'
                : cn('border shadow-sm', theme.border, theme.tint, theme.text),
            )}
          >
            <span className="hidden sm:inline">{percent > 0 ? 'Continue' : 'Explore'}</span>
            <ArrowRight
              className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </span>
        </span>
      </button>
    </article>
  );
});

/** Picks the right bespoke simulator for a module, with an honest fallback. */
function ModuleSimulator({ module, theme }: { module: StudioModule; theme: StudioTrackTheme }): JSX.Element {
  return (
    <div className="rounded-2xl border border-slate-900/[0.07] bg-white/50 px-4 py-8 text-center dark:border-white/[0.08] dark:bg-white/[0.03]">
      <Activity className={cn('mx-auto h-5 w-5', theme.text)} strokeWidth={2} aria-hidden="true" />
      <p className="mt-2 text-[12px] font-semibold text-slate-700 dark:text-slate-200">
        A bespoke simulator for {module.shortTitle} is on the way.
      </p>
      <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
        Use the visual concept notes and the rapid MCQ drill for this module while the interactive model is being built.
      </p>
    </div>
  );
}

/** Calm empty state for a track whose module list has been cleared. */
function DirectoryEmpty({ trackId }: { trackId: TrackId }): JSX.Element {
  return (
    <div className="px-4 py-12 text-center sm:py-14">
      <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-slate-900/[0.07] bg-white/70 text-slate-400 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-slate-500">
        <BookOpen className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <p className="mt-3 text-[13px] font-semibold text-slate-700 dark:text-slate-200">No modules yet</p>
      <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
        The {trackId === 'NEET_UG' ? 'UG' : 'PG'} curriculum is being rebuilt. New modules will appear here as they are published.
      </p>
      <button
        type="button"
        onClick={() => navigate('/')}
        className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/70 px-3 py-1.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-slate-300 dark:hover:text-white"
      >
        <ArrowLeft className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
        Back to hub
      </button>
    </div>
  );
}

/** Sticky glass header for the dedicated module study page. */
function ModuleStudyHeader({
  module,
  number,
  progress,
  theme,
  onBack,
}: {
  module: StudioModule;
  number: string;
  progress: number;
  theme: StudioTrackTheme;
  onBack: () => void;
}): JSX.Element {
  const percent = Math.round(progress * 100);

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-slate-200/70 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-white/[0.08] dark:bg-slate-900/90">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2.5 px-4 sm:h-16 sm:gap-4 sm:px-6">
        {/* Back */}
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to modules"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-900/[0.08] bg-white/70 text-slate-600 transition-colors hover:border-slate-900/[0.14] hover:bg-white hover:text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08] dark:hover:text-white sm:w-auto sm:px-3"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          <span className="hidden text-[11px] font-medium sm:inline">Modules</span>
        </button>

        <span className="hidden h-6 w-px shrink-0 bg-slate-200 dark:bg-white/10 sm:block" aria-hidden="true" />

        {/* Title */}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
            <span className="shrink-0">Module {number}</span>
            <span
              className={cn(
                'inline-flex shrink-0 items-center rounded px-1.5 py-px text-[8.5px] font-bold tracking-[0.12em]',
                theme.tint,
                theme.text,
              )}
            >
              {theme.eyebrow}
            </span>
          </p>
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white sm:text-[16px]">
              {module.title}
            </h1>
            <span className="hidden shrink-0 text-[10.5px] font-medium text-slate-400 dark:text-slate-500 md:inline">
              {module.highYield ? `${module.weightage} · ` : ''}
              {module.durationMinutes} min
            </span>
          </div>
        </div>

        {/* Progress */}
        <span
          className="shrink-0"
          title={`${percent}% complete — progress autosaves on this device`}
          aria-label={`${percent}% of this module complete`}
          role="img"
        >
          <ProgressRing value={progress} size={34} strokeWidth={3} colorClassName={theme.ring}>
            <span className="text-[9px] font-bold tabular-nums">{percent}%</span>
          </ProgressRing>
        </span>
      </div>
    </header>
  );
}

/**
 * Track Workspace (`/track/ug`, `/track/pg`)
 * ---------------------------------------------------------------------------
 * Clean-directory-first architecture with dedicated full-screen study pages.
 * `activeModuleId === null` shows a scannable list of module header cards;
 * clicking "Explore Module" swaps in a dedicated study page (sticky glass
 * header + back navigation + tabbed workspace) with no inline accordion. Back
 * returns to the directory and restores the exact scroll position.
 */
export function TrackModuleDirectoryPage({ trackId }: TrackModuleDirectoryPageProps): JSX.Element {
  const isPg = trackId === 'NEET_PG';
  const theme = STUDIO_TRACK_THEME[trackId];
  const tabs = tabsFor(trackId);
  const { modules, isFetching } = useStudioModules(trackId);
  const setSpotlightTrack = useAppStore((state) => state.setSpotlightTrack);
  const cardRatings = useStudioStore((state) => state.cardRatings);
  const mcqAnswers = useStudioStore((state) => state.mcqAnswers);
  const openModule = useStudioStore((state) => state.openModule);
  const pearls = useRecallStore((state) => state.pearls);
  const savePearl = useRecallStore((state) => state.savePearl);
  const removePearl = useRecallStore((state) => state.removePearl);
  const reduceMotion = usePrefersReducedMotion();

  /* Directory ↔ dedicated study page routing. A vault deep link
     (`/track/pg?module=<id>`) opens the module that saved the item, and
     search deep links may also request a note section (`section=05`) or tab
     (`tab=flashcards`). */
  const basePath = trackId === 'NEET_UG' ? '/track/ug' : '/track/pg';
  const [activeModuleId, setActiveModuleId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('module');
  });
  const [tabsByModule, setTabsByModule] = useState<Record<string, StudioTabId>>(() => {
    if (typeof window === 'undefined') return {};
    const params = new URLSearchParams(window.location.search);
    const moduleId = params.get('module');
    const tab = params.get('tab');
    if (moduleId && (tab === 'notes' || tab === 'simulator' || tab === 'flashcards')) {
      return { [moduleId]: tab };
    }
    return {};
  });
  const [focusSection, setFocusSection] = useState<{ num: string; nonce: number } | null>(() => {
    if (typeof window === 'undefined') return null;
    const section = new URLSearchParams(window.location.search).get('section');
    return section ? { num: section, nonce: 0 } : null;
  });
  const [topicsByModule, setTopicsByModule] = useState<Record<string, string | null>>({});
  const [search, setSearch] = useState('');
  const directoryScrollRef = useRef(0);
  const restoreScrollRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const handledLocationNonceRef = useRef(location.nonce);

  /* Saved edits: the curated bundle is always the base, the override patches it. */
  const { index: contentIndex } = useContentIndex(trackId);
  const mergedModules = useMemo(
    () => modules.map((module) => applyIndexEntry(module, contentIndex?.modules[module.id])),
    [modules, contentIndex],
  );
  const {
    override: moduleOverride,
    version: moduleVersion,
    isFetching: moduleFetching,
  } = useContentModule(trackId, activeModuleId);
  const indexedModule = activeModuleId
    ? (mergedModules.find((module) => module.id === activeModuleId) ?? null)
    : null;

  const queryClient = useQueryClient();
  const editModuleId = useContentEditStore((state) => state.moduleId);
  const draft = useContentEditStore((state) => state.draft);
  const baseVersion = useContentEditStore((state) => state.baseVersion);
  const editStatus = useContentEditStore((state) => state.status);
  const editError = useContentEditStore((state) => state.error);
  const editConflict = useContentEditStore((state) => state.conflict);
  const isDirty = useContentEditStore(selectIsDirty);
  const beginEdit = useContentEditStore((state) => state.begin);
  const setAt = useContentEditStore((state) => state.setAt);
  const discardDraft = useContentEditStore((state) => state.discard);
  const setSaving = useContentEditStore((state) => state.setSaving);
  const setSaved = useContentEditStore((state) => state.setSaved);
  const setEditError = useContentEditStore((state) => state.setError);
  const endEdit = useContentEditStore((state) => state.end);

  const [editUnlocked, setEditUnlocked] = useState<boolean>(() => isEditUnlocked());
  const savedModule = indexedModule ? applyModuleOverride(indexedModule, moduleOverride) : null;
  const editing = savedModule !== null && editModuleId === savedModule.id;
  /* While editing, the page previews the draft — the header included. */
  const activeModule =
    indexedModule && editing ? applyModuleOverride(indexedModule, draft) : savedModule;

  /* `?edit=1` unlocks this browser once, `?edit=0` relocks it; both disappear
     from the URL immediately. */
  useEffect(() => {
    const action = consumeEditParam();
    if (action === 'unlock') setEditUnlocked(true);
    if (action === 'lock') setEditUnlocked(false);
  }, []);

  /* Leaving the module ends the session; an unsaved draft is kept on disk. */
  useEffect(() => {
    const session = useContentEditStore.getState();
    if (session.moduleId && session.moduleId !== (activeModule?.id ?? null)) {
      if (selectIsDirty(session)) saveDraft(session.moduleId, session.draft);
      session.end();
    }
  }, [activeModule?.id]);

  /* Draft autosave — 500 ms keeps typing smooth and the disk copy current.
     Returning to the published text removes an obsolete disk draft, but only
     when that draft is exactly this session's (never another tab's). */
  useEffect(() => {
    if (!editing || !activeModule) return undefined;
    const moduleId = activeModule.id;
    const timer = window.setTimeout(() => {
      if (isDirty) saveDraft(moduleId, draft);
      else clearDraft(moduleId, draft);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [editing, activeModule?.id, isDirty, draft]);

  /* The browser prompt for reloads and tab closes; the draft is flushed too. */
  useUnsavedChangesGuard(editing && isDirty);
  useEffect(() => {
    if (!editing || !isDirty) return undefined;
    const flush = (): void => {
      const session = useContentEditStore.getState();
      if (session.moduleId && selectIsDirty(session)) saveDraft(session.moduleId, session.draft);
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, [editing, isDirty]);

  /* The in-memory session is page-scoped; the disk draft survives a reload. */
  useEffect(
    () => () => {
      const session = useContentEditStore.getState();
      if (session.moduleId && selectIsDirty(session)) saveDraft(session.moduleId, session.draft);
      session.end();
    },
    [],
  );

  /* Keep the hub/AI spotlight in sync with the active workspace track. */
  useEffect(() => {
    setSpotlightTrack(trackId);
  }, [trackId, setSpotlightTrack]);

  /* Remember the module the student last opened. Keyed by id only: while
     editing, `activeModule` is a fresh object on every keystroke, and this
     must not write to the persisted store each time. */
  useEffect(() => {
    if (activeModuleId) openModule(activeModuleId, trackId);
  }, [activeModuleId, trackId, openModule]);

  /* Study pages open at the top; returning restores the directory scroll. */
  useEffect(() => {
    if (activeModuleId) {
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    if (restoreScrollRef.current) {
      restoreScrollRef.current = false;
      window.scrollTo({ top: directoryScrollRef.current, behavior: 'auto' });
    }
  }, [activeModuleId]);

  /* Entering a studio track from the hub always lands at the top of the page. */
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  /* Guard against a stale id after the module index reconciles. */
  useEffect(() => {
    if (activeModuleId && modules.length > 0 && !modules.some((module) => module.id === activeModuleId)) {
      setActiveModuleId(null);
    }
  }, [modules, activeModuleId]);

  /* "/" focuses the directory filter — the same gesture students use in ⌘K. */
  useEffect(() => {
    if (activeModuleId) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      event.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModuleId]);

  const progressFor = useMemo(
    () =>
      (module: StudioModule): number => {
        const rated = module.flashcards.filter((card) => cardRatings[card.id]).length;
        const answered = module.mcqs.filter(
          (mcq) => mcqAnswers[studioModuleKey(module.id, mcq.id)] !== undefined,
        ).length;
        /* PG modules carry a lazy extra practice bank; its items are counted
           via static counts + their id prefixes so progress stays accurate
           without loading every bank chunk. */
        const num = moduleNumberOf(mergedModules, module.id);
        const extra = isPg ? extraPracticeCounts(num) : { flashcards: 0, mcqs: 0 };
        const extraRated = Math.min(
          extra.flashcards,
          Object.keys(cardRatings).filter((id) => id.startsWith(`pg${num}-xf`)).length,
        );
        const extraAnswered = Math.min(
          extra.mcqs,
          Object.keys(mcqAnswers).filter((key) => key.startsWith(`${module.id}:pg${num}-xq`)).length,
        );
        const total =
          module.flashcards.length + extra.flashcards + module.mcqs.length + extra.mcqs;
        return total === 0 ? 0 : (rated + extraRated + answered + extraAnswered) / total;
      },
    [cardRatings, mcqAnswers, mergedModules, isPg],
  );

  const overallProgress = useMemo(() => {
    if (mergedModules.length === 0) return 0;
    return mergedModules.reduce((total, module) => total + progressFor(module), 0) / mergedModules.length;
  }, [mergedModules, progressFor]);

  const totalCards = mergedModules.reduce(
    (total, module, index) =>
      total +
      module.flashcards.length +
      (isPg ? extraPracticeCounts(String(index + 1).padStart(2, '0')).flashcards : 0),
    0,
  );
  const totalMcqs = mergedModules.reduce(
    (total, module, index) =>
      total +
      module.mcqs.length +
      (isPg ? extraPracticeCounts(String(index + 1).padStart(2, '0')).mcqs : 0),
    0,
  );

  /* Filtering runs on a deferred copy of the query so typing stays at
     full frame rate even while the 40-module list re-renders. */
  const deferredSearch = useDeferredValue(search);
  const filtered = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase();
    if (!term) return mergedModules;
    return mergedModules.filter((module) => cachedHaystack(module).includes(term));
  }, [mergedModules, deferredSearch]);

  const openStudy = useCallback(
    (moduleId: string): void => {
      directoryScrollRef.current = window.scrollY;
      restoreScrollRef.current = false;
      setFocusSection(null);
      setActiveModuleId(moduleId);
      navigate(`${basePath}?module=${encodeURIComponent(moduleId)}`);
    },
    [basePath],
  );

  /* One guard for every in-app way out of an edited module. Stable identity
     keeps the deep-link effect below from re-running on every render. */
  const leaveEditing = useCallback((): boolean => {
    const session = useContentEditStore.getState();
    if (!session.moduleId) return true;
    if (selectIsDirty(session)) {
      const proceed = window.confirm(
        'You have unsaved changes for this module. Leave without saving? Your draft stays on this device.',
      );
      if (!proceed) return false;
      saveDraft(session.moduleId, session.draft);
    }
    endEdit();
    return true;
  }, [endEdit]);

  const backToModules = (): void => {
    if (!leaveEditing()) return;
    restoreScrollRef.current = true;
    setFocusSection(null);
    setActiveModuleId(null);
    navigate(basePath);
  };

  const goToModule = (moduleId: string): void => {
    if (!leaveEditing()) return;
    setSearch('');
    setFocusSection(null);
    setActiveModuleId(moduleId);
    navigate(`${basePath}?module=${encodeURIComponent(moduleId)}`);
  };

  /* Search results, the Offline Vault and browser back/forward all change
     `/track/pg?module=…&section=…&tab=…`; apply those deep links to the live
     workspace without remounting the page. */
  useEffect(() => {
    if (location.nonce === handledLocationNonceRef.current) return;
    handledLocationNonceRef.current = location.nonce;
    const params = new URLSearchParams(location.search);
    const requestedModule = params.get('module');
    const requestedSection = params.get('section');
    const requestedTab = params.get('tab');

    const restoreCurrentUrl = (): void => {
      const restore = activeModuleId
        ? `${basePath}?module=${encodeURIComponent(activeModuleId)}`
        : basePath;
      window.history.replaceState(null, '', restore);
    };

    if (!requestedModule) {
      if (activeModuleId !== null) {
        if (!leaveEditing()) {
          restoreCurrentUrl();
          return;
        }
        restoreScrollRef.current = true;
        setActiveModuleId(null);
        setSearch('');
      }
      setFocusSection(null);
      return;
    }

    if (requestedModule !== activeModuleId) {
      if (!mergedModules.some((module) => module.id === requestedModule)) return;
      if (!leaveEditing()) {
        restoreCurrentUrl();
        return;
      }
      restoreScrollRef.current = false;
      setActiveModuleId(requestedModule);
    }

    if (requestedTab === 'notes' || requestedTab === 'simulator' || requestedTab === 'flashcards') {
      setTabsByModule((previous) =>
        previous[requestedModule] === requestedTab
          ? previous
          : { ...previous, [requestedModule]: requestedTab },
      );
    }
    if (requestedSection) {
      setFocusSection((previous) => ({ num: requestedSection, nonce: (previous?.nonce ?? 0) + 1 }));
    } else {
      setFocusSection(null);
    }
  }, [location.nonce, location.search, activeModuleId, basePath, mergedModules, leaveEditing]);

  const setTab = (moduleId: string, tab: StudioTabId): void => {
    setTabsByModule((previous) => ({ ...previous, [moduleId]: tab }));
  };

  const startEditing = (): void => {
    if (!activeModule) return;
    const saved = moduleOverride;
    const restored = readDraft(activeModule.id);

    /* A draft from a previous visit is only restored when it differs. */
    let nextDraft = saved;
    if (restored && !overridesEqual(restored, saved ?? {})) {
      if (window.confirm('An unsaved draft for this module exists on this device. Restore it?')) {
        nextDraft = restored;
      }
      /* Declining keeps the draft on disk: the prompt never promised that
         "No" would delete it, and a shared browser must not lose it. */
    } else if (restored) {
      clearDraft(activeModule.id);
    }

    beginEdit(activeModule.id, moduleVersion, nextDraft, saved);
  };

  const saveEdits = async (): Promise<void> => {
    if (!activeModule || !editing) return;
    const moduleId = activeModule.id;
    const sentDraft = draft;

    /* Catch an empty or over-long field before the round trip so the message
       can name where it is. The server validates again. */
    const validation = moduleOverrideSchema.safeParse(sentDraft);
    if (!validation.success) {
      const first = validation.error.issues[0];
      setEditError(
        first
          ? `This can't be saved yet — ${describeValidationIssue(first)}.`
          : 'This can’t be saved yet — check for empty or over-long fields.',
      );
      return;
    }

    setSaving();
    try {
      const result = await saveModuleOverride({
        track: trackId,
        moduleId,
        baseVersion,
        override: sentDraft,
      });

      const response = {
        moduleId,
        version: result.version,
        updatedAtISO: result.updatedAtISO,
        override: sentDraft,
      };
      queryClient.setQueryData(contentModuleKey(trackId, moduleId), response);
      writeModuleCache(trackId, moduleId, response);
      /* Keep anything typed while the request was in flight. */
      const keptNewer = setSaved(sentDraft, result.version);
      if (keptNewer) {
        saveDraft(moduleId, useContentEditStore.getState().draft);
      } else {
        clearDraft(moduleId, sentDraft);
      }
      void queryClient.invalidateQueries({ queryKey: contentIndexKey(trackId) });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setEditError(
          'The published content changed on another device. Load the latest text to keep your draft, then save again.',
          true,
        );
      } else if (error instanceof ApiError && error.status === 422) {
        setEditError('Some text is not allowed — check for empty required fields or over-long entries.');
      } else if (error instanceof ApiError && (error.status === 413 || error.status === 429)) {
        setEditError(error.message);
      } else {
        setEditError('The save failed. Your edits are still here — try again in a moment.');
      }
    }
  };

  const reloadLatest = async (): Promise<void> => {
    if (!activeModule) return;
    const moduleId = activeModule.id;
    const currentDraft = draft;
    setSaving();
    try {
      const latest = await fetchModuleOverride(trackId, moduleId);
      const response = latest;
      queryClient.setQueryData(contentModuleKey(trackId, moduleId), response);
      writeModuleCache(trackId, moduleId, response);
      /* Rebase onto the server version without dropping the doctor's text. */
      beginEdit(moduleId, latest.version, currentDraft, latest.override ?? {});
      void queryClient.invalidateQueries({ queryKey: contentIndexKey(trackId) });
    } catch {
      setEditError('Could not load the latest text. Check your connection and try again.', true);
    }
  };

  const discardEdits = (): void => {
    if (!activeModule) return;
    clearDraft(activeModule.id);
    discardDraft();
  };

  const revertEdits = async (): Promise<void> => {
    if (!activeModule) return;
    setSaving();
    try {
      const result = await revertModuleOverride(trackId, activeModule.id, baseVersion);
      const response = {
        moduleId: activeModule.id,
        version: result.version,
        updatedAtISO: result.updatedAtISO,
        override: null,
      };
      queryClient.setQueryData(contentModuleKey(trackId, activeModule.id), response);
      writeModuleCache(trackId, activeModule.id, response);
      clearDraft(activeModule.id, draft);
      void queryClient.invalidateQueries({ queryKey: contentIndexKey(trackId) });
      endEdit();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setEditError(
          'The published content changed on another device. Nothing was reverted — load the latest text and review your edits.',
          true,
        );
        return;
      }
      setEditError(
        error instanceof ApiError
          ? error.message
          : 'The revert failed. Nothing was changed — try again in a moment.',
      );
    }
  };

  const exitEditing = (): void => {
    if (!activeModule) return;
    if (isDirty) {
      const proceed = window.confirm(
        'You have unsaved changes. Exit edit mode? Your draft stays on this device until you save.',
      );
      if (!proceed) return;
      saveDraft(activeModule.id, draft);
    }
    endEdit();
  };

  /* Editing hides the simulator: its notes-only canvas is what gets saved. */
  const visibleTabs = editing ? tabs.filter((entry) => entry.id !== 'simulator') : tabs;
  const storedTab = activeModule ? tabsByModule[activeModule.id] : undefined;
  const currentTab: StudioTabId =
    storedTab && visibleTabs.some((entry) => entry.id === storedTab) ? storedTab : 'notes';
  const activeTab: StudioTabId = editing && currentTab === 'simulator' ? 'notes' : currentTab;

  /* Extra PG practice bank: lazy per-module chunk merged into the
     Flashcards & Rapid MCQs tab. Never merged while editing, so bank items
     cannot leak into saved content overrides. */
  const [practiceBank, setPracticeBank] = useState<{
    moduleId: string;
    bank: PracticeBank | null;
  } | null>(null);
  const practiceBankLoading =
    isPg &&
    !editing &&
    activeTab === 'flashcards' &&
    activeModule !== null &&
    practiceBank?.moduleId !== activeModule.id;
  useEffect(() => {
    if (!practiceBankLoading || !activeModule) return undefined;
    let alive = true;
    const moduleId = activeModule.id;
    void fetchPracticeBank(moduleNumberOf(mergedModules, moduleId)).then((bank) => {
      if (alive) setPracticeBank({ moduleId, bank });
    });
    return () => {
      alive = false;
    };
  }, [practiceBankLoading, activeModule, mergedModules]);
  const practiceModule: StudioModule | null = useMemo(() => {
    if (!activeModule) return null;
    if (editing || !isPg || practiceBank?.moduleId !== activeModule.id || !practiceBank.bank) {
      return activeModule;
    }
    const cardIds = new Set(activeModule.flashcards.map((card) => card.id));
    const mcqIds = new Set(activeModule.mcqs.map((mcq) => mcq.id));
    return {
      ...activeModule,
      flashcards: [
        ...activeModule.flashcards,
        ...practiceBank.bank.flashcards.filter((card) => !cardIds.has(card.id)),
      ],
      mcqs: [
        ...activeModule.mcqs,
        ...practiceBank.bank.mcqs.filter((mcq) => !mcqIds.has(mcq.id)),
      ],
    };
  }, [activeModule, editing, isPg, practiceBank]);

  const activeOverview = activeModule ? overviewForModule(activeModule.id) : undefined;
  const activeNumber = activeModule ? moduleNumberOf(mergedModules, activeModule.id) : '';
  const activePercent = activeModule ? Math.round(progressFor(activeModule) * 100) : 0;
  const overviewDescription = activeModule
    ? (activeOverview?.description ?? activeModule.tagline ?? activeModule.summary)
    : '';
  const learningAreas = activeModule
    ? (activeOverview?.learningAreas ?? topicTagsFor(activeModule).slice(0, 5))
    : [];
  const overviewGuideline = activeModule
    ? (activeOverview?.guideline ?? activeModule.sourceTag)
    : '';
  const summaryText = activeModule ? `${activeModule.title} — ${overviewDescription}` : '';
  const summarySaved = pearls.some((pearl) => pearl.text === summaryText);

  return activeModule ? (
    <motion.div
      key={`study-${activeModule.id}`}
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      <ModuleStudyHeader
        module={activeModule}
        number={moduleNumberOf(mergedModules, activeModule.id)}
        progress={progressFor(activeModule)}
        theme={theme}
        onBack={backToModules}
      />

      <main
        className={cn(
          'relative mx-auto max-w-6xl px-4 pb-16 pt-[calc(5rem_+_env(safe-area-inset-top))] sm:pt-[calc(6rem_+_env(safe-area-inset-top))]',
          editing && 'pb-[calc(var(--module-save-bar-height,7rem)+1rem)]',
        )}
      >
        {/* Overview — short introduction, key learning areas and compact metadata */}
        <section
          className={cn(
            'overflow-hidden rounded-[24px]',
            isPg
              ? 'pg-surface'
              : 'border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-white/[0.08] dark:bg-slate-950/50',
          )}
          aria-label={`${activeModule.title} overview`}
        >
          {isPg ? <div className="pg-hairline h-[3px] w-full" aria-hidden="true" /> : null}
          <div className="px-4 py-3.5 sm:px-6 sm:py-5 lg:px-7 lg:py-6">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span
                  className={cn(
                    'inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em]',
                    theme.tint,
                    theme.text,
                  )}
                >
                  {theme.eyebrow}
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Module {activeNumber}
                </span>
                <span className="h-3 w-px bg-slate-900/10 dark:bg-white/15" aria-hidden="true" />
                <span className="text-[9.5px] font-medium uppercase tracking-[0.15em] text-slate-400 dark:text-slate-500">
                  Module overview
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {editUnlocked ? (
                  editing ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[9.5px] font-semibold text-indigo-700 dark:border-indigo-400/30 dark:text-indigo-300">
                      <Pencil className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                      Editing
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={startEditing}
                      disabled={moduleFetching}
                      title={moduleFetching ? 'Loading saved edits…' : 'Edit this module'}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-white px-2.5 py-1 text-[9.5px] font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900 disabled:cursor-wait disabled:opacity-50 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:text-white"
                    >
                      <Pencil className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                      Edit module
                    </button>
                  )
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    const saved = pearls.find((pearl) => pearl.text === summaryText);
                    if (saved) {
                      removePearl(saved.id);
                      return;
                    }
                    savePearl({
                      text: summaryText,
                      query: `${activeModule.title} — module overview`,
                      track: activeModule.track,
                      sourceTag: `${overviewGuideline} · Module overview`,
                      kind: 'summary',
                      moduleId: activeModule.id,
                    });
                  }}
                  aria-pressed={summarySaved}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[9.5px] font-semibold transition-colors',
                    summarySaved
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300'
                      : 'border-slate-200/80 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-slate-300 dark:hover:text-white',
                  )}
                >
                  {summarySaved ? (
                    <BookmarkCheck className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Bookmark className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{summarySaved ? 'Saved to Vault' : 'Save overview to Vault'}</span>
                  <span className="sm:hidden">{summarySaved ? 'Saved' : 'Save'}</span>
                </button>
              </div>
            </div>

            <h2
              className={cn(
                'mt-2.5 max-w-3xl leading-snug text-slate-900 dark:text-white sm:mt-3',
                isPg
                  ? 'font-serif text-[26px] font-normal tracking-[-0.01em] text-indigo-950 dark:text-white sm:text-[32px]'
                  : 'text-[19px] font-semibold tracking-[-0.015em] sm:text-[22px] lg:text-[24px]',
              )}
            >
              {activeModule.title}
            </h2>

            <p className="mt-2 max-w-2xl text-[13px] leading-[1.7] text-slate-600 dark:text-slate-300 sm:mt-2.5 sm:text-[14px]">
              {overviewDescription}
            </p>

            <div className="mt-3 border-t border-slate-900/[0.06] pt-3 dark:border-white/[0.08] sm:mt-4 sm:pt-3.5">
              <p
                id={`${activeModule.id}-learning-areas`}
                className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500"
              >
                Key learning areas
              </p>
              <ul
                className="mt-2 flex flex-wrap gap-1.5"
                aria-labelledby={`${activeModule.id}-learning-areas`}
              >
                {learningAreas.map((area) => (
                  <li
                    key={area}
                    className="inline-flex items-center rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-1 text-[10.5px] font-medium leading-none text-slate-600 dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300"
                  >
                    {area}
                  </li>
                ))}
              </ul>
            </div>

            <dl className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-900/[0.06] pt-3 text-[10.5px] leading-relaxed text-slate-600 sm:mt-4 sm:gap-x-5 sm:pt-3.5 dark:border-white/[0.08] dark:text-slate-300">
              <div className="flex w-full min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 sm:w-auto">
                <dt className="inline-flex shrink-0 items-center gap-1 font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  <BookOpen className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  Guideline / source
                </dt>
                <dd className="min-w-0 break-words font-medium text-slate-600 dark:text-slate-300">
                  {overviewGuideline}
                </dd>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <dt className="inline-flex items-center gap-1 font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  <Clock3 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  Study time
                </dt>
                <dd className="font-medium text-slate-600 dark:text-slate-300">
                  {activeModule.durationMinutes} min
                </dd>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <dt className="inline-flex items-center gap-1 font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  <Signal className={cn('h-3 w-3 shrink-0', theme.text)} strokeWidth={2.2} aria-hidden="true" />
                  Yield
                </dt>
                <dd className="font-medium text-slate-600 dark:text-slate-300">{activeModule.weightage}</dd>
              </div>
              <div className="inline-flex items-center gap-1.5">
                <dt className="inline-flex items-center gap-1 font-semibold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">
                  <GraduationCap className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  Progress
                </dt>
                <dd className="font-medium tabular-nums text-slate-600 dark:text-slate-300">
                  {activePercent}%
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {editing ? (
          <EditorProvider value={{ draft, setAt }}>
            <ModuleDetailsEditor module={activeModule} />
          </EditorProvider>
        ) : null}

        {/* Segmented mode switcher */}
        <div
          role="tablist"
          aria-label={`${activeModule.title} views`}
          className={cn(
            'relative mt-4 grid gap-0.5 rounded-2xl border border-slate-900/[0.07] bg-white p-1 shadow-sm dark:border-white/[0.09] dark:bg-slate-950 sm:p-1.5',
            isPg && 'border-indigo-950/[0.1] dark:border-indigo-200/[0.14]',
          )}
          style={{ gridTemplateColumns: `repeat(${visibleTabs.length}, minmax(0, 1fr))` }}
        >
          {visibleTabs.map((entry, tabIndex) => {
            const active = activeTab === entry.id;
            const Icon = entry.icon;
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                id={`module-tab-btn-${entry.id}`}
                aria-selected={active}
                aria-controls="module-tab-panel"
                aria-label={entry.label}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(activeModule.id, entry.id)}
                onKeyDown={(event) => {
                  const last = visibleTabs.length - 1;
                  let nextIndex: number | null = null;
                  if (event.key === 'ArrowRight') nextIndex = tabIndex === last ? 0 : tabIndex + 1;
                  if (event.key === 'ArrowLeft') nextIndex = tabIndex === 0 ? last : tabIndex - 1;
                  if (event.key === 'Home') nextIndex = 0;
                  if (event.key === 'End') nextIndex = last;
                  if (nextIndex === null) return;
                  event.preventDefault();
                  const nextTab = visibleTabs[nextIndex];
                  setTab(activeModule.id, nextTab.id);
                  document.getElementById(`module-tab-btn-${nextTab.id}`)?.focus();
                }}
                className={cn(
                  'relative rounded-xl px-2 py-2.5 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600/60 sm:text-[12px]',
                  active
                    ? 'text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                )}
              >
                {active ? (
                  <motion.span
                    layoutId={`module-tab-${activeModule.id}`}
                    className={cn('absolute inset-0 rounded-xl bg-gradient-to-r shadow-sm', theme.gradient)}
                    transition={{ type: 'spring', stiffness: 430, damping: 34 }}
                  />
                ) : null}
                <span className="relative z-10 inline-flex items-center justify-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                  <span className="hidden sm:inline">{entry.label}</span>
                  <span className="sm:hidden">{entry.short}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Active tab canvas */}
        <motion.div
          key={`${activeModule.id}:${activeTab}`}
          role="tabpanel"
          id="module-tab-panel"
          aria-labelledby={`module-tab-btn-${activeTab}`}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="mt-4"
        >
          <EditorProvider value={editing ? { draft, setAt } : null}>
          {activeTab === 'notes' && editing ? (
            <ConceptNotes
              module={activeModule}
              theme={theme}
              topicFilter={topicsByModule[activeModule.id] ?? null}
              onClearTopic={() => setTopicsByModule((previous) => ({ ...previous, [activeModule.id]: null }))}
            />
          ) : null}

          {activeTab === 'notes' && !editing ? (
            <VisualConceptNotes
              module={activeModule}
              number={moduleNumberOf(mergedModules, activeModule.id)}
              focusSection={focusSection}
            />
          ) : null}

          {activeTab === 'simulator' ? (
            <ModuleSimulator module={activeModule} theme={theme} />
          ) : null}

          {activeTab === 'flashcards' ? (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/[0.09] px-2 py-0.5 text-[9px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <Trophy className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                  Mastered{' '}
                  {
                    (practiceModule ?? activeModule).flashcards.filter((card) => {
                      const rating = cardRatings[card.id]?.rating;
                      return rating === 'good' || rating === 'easy';
                    }).length
                  }
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/[0.09] px-2 py-0.5 text-[9px] font-semibold text-amber-700 dark:text-amber-300">
                  <Clock3 className="h-2.5 w-2.5" strokeWidth={2} aria-hidden="true" />
                  Needs review{' '}
                  {(practiceModule ?? activeModule).flashcards.filter((card) => cardRatings[card.id]?.rating === 'again').length}
                </span>
                <span className="ml-auto text-[9px] text-slate-400">Saved locally · conceptual-obgyn:studio-v1</span>
              </div>

              {practiceBankLoading ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400" role="status">
                  Loading extra practice bank…
                </p>
              ) : isPg && !editing && practiceBank?.moduleId === activeModule.id && !practiceBank.bank ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400" role="status">
                  Extra practice bank could not be loaded — showing the bundled cards and MCQs.
                </p>
              ) : null}

              <FlashcardDeck module={practiceModule ?? activeModule} theme={theme} />

              <div className="border-t border-slate-900/[0.06] pt-3 dark:border-white/[0.06]">
                <McqRail module={practiceModule ?? activeModule} theme={theme} variant="inline" />
              </div>
            </div>
          ) : null}
          </EditorProvider>
        </motion.div>

        {/* Footer pagination */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/[0.06] pt-4 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={backToModules}
            className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-all hover:bg-slate-200 dark:bg-white/[0.08] dark:text-slate-200 dark:hover:bg-white/[0.14]"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
            Back to Modules
          </button>

          {(() => {
            const index = mergedModules.findIndex((module) => module.id === activeModule.id);
            const next = index >= 0 ? (mergedModules[index + 1] ?? null) : null;
            if (!next) {
              return (
                <span className="inline-flex items-center gap-1 rounded-full border border-slate-900/[0.06] bg-white/50 px-3 py-1.5 text-[10px] font-medium text-slate-400 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-500">
                  You are at the last module
                </span>
              );
            }
            return (
              <button
                type="button"
                onClick={() => goToModule(next.id)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                  theme.border,
                  theme.tint,
                  theme.text,
                )}
              >
                Next Module: <span className="hidden sm:inline">{next.title}</span>
                <span className="sm:hidden">{next.shortTitle}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              </button>
            );
          })()}
        </div>
      </main>

      {editing ? (
        <ModuleSaveBar
          dirty={isDirty}
          status={editStatus}
          error={editError}
          conflict={editConflict}
          onSave={() => void saveEdits()}
          onReloadLatest={() => void reloadLatest()}
          onDiscard={discardEdits}
          onRevert={() => void revertEdits()}
          onExit={exitEditing}
        />
      ) : null}
    </motion.div>
  ) : (
    <motion.div
      key="directory"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      <Navbar />
      <main className="relative mx-auto max-w-6xl px-3 pb-14 pt-[calc(1.25rem_+_env(safe-area-inset-top))] sm:px-5 sm:pt-[calc(1.75rem_+_env(safe-area-inset-top))] lg:px-8">
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 28 }}
          className="px-1"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.07] pb-3 dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Back to hub"
              className="group/back inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/70 pl-1 pr-3 text-[11px] font-semibold text-slate-600 shadow-[0_1px_2px_rgba(15,23,42,0.06)] backdrop-blur-md transition-all duration-200 hover:border-slate-900/[0.14] hover:bg-white hover:text-slate-900 hover:shadow-[0_8px_18px_-10px_rgba(15,23,42,0.45)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/40 motion-reduce:transition-none dark:border-white/[0.10] dark:bg-white/[0.05] dark:text-slate-300 dark:hover:bg-white/[0.10] dark:hover:text-white"
            >
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-slate-900/[0.05] transition-colors duration-200 group-hover/back:bg-slate-900/[0.09] dark:bg-white/[0.08] dark:group-hover/back:bg-white/[0.16]"
                aria-hidden="true"
              >
                <ArrowLeft
                  className="h-3 w-3 transition-transform duration-200 ease-out-expo group-hover/back:-translate-x-0.5 motion-reduce:transition-none"
                  strokeWidth={2.4}
                />
              </span>
              <span className="hidden sm:inline">Back to Hub</span>
              <span className="sm:hidden">Hub</span>
            </button>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em]',
                theme.border,
                theme.tint,
                theme.text,
              )}
            >
              {trackId === 'NEET_UG' ? (
                <GraduationCap className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Stethoscope className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              )}
              {theme.eyebrow}
            </span>
          </div>

          <div className="mt-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <div className="min-w-0 max-w-2xl">
              {isPg ? (
                <>
                  <p className="pg-eyebrow">Postgraduate · Obstetrics &amp; Gynaecology</p>
                  <h1 className="mt-2 font-serif text-[40px] font-normal leading-[1.05] tracking-[-0.01em] text-indigo-950 dark:text-white sm:text-[52px]">
                    The Clinical <span className="italic text-indigo-800 dark:text-indigo-200">Vault</span>
                  </h1>
                  <p className="mt-3 max-w-xl text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {theme.subtitle}
                  </p>
                </>
              ) : (
                <>
                  <h1 className="flex items-start gap-2.5 text-[23px] font-semibold leading-[1.15] tracking-[-0.022em] text-slate-900 dark:text-white sm:text-[27px]">
                    <span
                      className={cn(
                        'mt-[3px] h-[25px] w-[3px] shrink-0 rounded-full bg-gradient-to-b sm:h-[29px]',
                        theme.gradient,
                      )}
                      aria-hidden="true"
                    />
                    {theme.title}
                  </h1>
                  <p className="mt-2 max-w-xl pl-[13px] text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {theme.subtitle}
                  </p>
                </>
              )}
            </div>

            {mergedModules.length > 0 ? (
              <div
                className={cn(
                  'w-full shrink-0 rounded-2xl p-4 lg:w-[308px]',
                  isPg
                    ? 'pg-surface'
                    : 'border border-slate-900/[0.07] bg-white/60 backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.04]',
                )}
              >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                  Track completion
                </p>
                <span className="text-[13px] font-bold tabular-nums text-slate-900 dark:text-white">
                  {Math.round(overallProgress * 100)}%
                </span>
              </div>
              <div
                className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-900/[0.07] dark:bg-white/[0.1]"
                role="progressbar"
                aria-label="Track completion"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(overallProgress * 100)}
              >
                <div
                  className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-500 ease-out motion-reduce:transition-none', theme.gradient)}
                  style={{ width: `${Math.round(overallProgress * 100)}%` }}
                />
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { label: 'Modules', value: mergedModules.length },
                  { label: 'Cards', value: totalCards },
                  { label: 'MCQs', value: totalMcqs },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-slate-900/[0.05] bg-white/50 px-2 py-1.5 dark:border-white/[0.06] dark:bg-white/[0.03]"
                  >
                    <dt className="text-[9.5px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                      {stat.label}
                    </dt>
                    <dd className="mt-0.5 text-[12.5px] font-semibold leading-none tabular-nums text-slate-900 dark:text-white">
                      {stat.value}
                    </dd>
                  </div>
                ))}
              </dl>
              </div>
            ) : null}
          </div>
        </motion.header>

        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 250, damping: 30, delay: 0.05 }}
          className={cn(
            'mt-6 overflow-hidden rounded-[24px]',
            isPg ? 'pg-surface' : 'glass-card glass-card-rigid',
          )}
          aria-label={`${theme.label} module directory`}
        >
          <div
            className={cn('h-[3px] w-full', isPg ? 'pg-hairline' : cn('bg-gradient-to-r', theme.gradient))}
            aria-hidden="true"
          />

          {/* ── Directory masthead ────────────────────────────────────────── */}
          <div className="border-b border-slate-900/[0.06] px-4 pb-4 pt-4 dark:border-white/[0.06] sm:px-6 sm:pb-5 sm:pt-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={cn(
                    'relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[14px] border bg-gradient-to-br text-white shadow-[0_10px_22px_-12px_rgba(15,23,42,0.65)]',
                    theme.border,
                    theme.gradient,
                  )}
                  aria-hidden="true"
                >
                  <span className="absolute inset-0 bg-gradient-to-b from-white/35 via-white/5 to-transparent" />
                  <svg
                    viewBox="0 0 24 24"
                    className="relative h-[18px] w-[18px]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3.5 20 8l-8 4.5L4 8l8-4.5Z" fill="currentColor" fillOpacity="0.28" />
                    <path d="m4 12.2 8 4.5 8-4.5" strokeOpacity="0.85" />
                    <path d="m4 16.4 8 4.5 8-4.5" strokeOpacity="0.5" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className={isPg ? 'pg-eyebrow' : 'eyebrow text-[10px] tracking-[0.2em]'}>
                    Module Directory
                  </p>
                  <h2
                    className={cn(
                      'mt-1 leading-tight text-slate-900 dark:text-white',
                      isPg
                        ? 'font-serif text-[26px] font-normal tracking-[-0.01em] text-indigo-950 dark:text-white'
                        : 'text-[17px] font-semibold tracking-tight',
                    )}
                  >
                    High-Yield Map
                  </h2>
                  <p className="mt-1 text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {isPg
                      ? `${mergedModules.length} guideline-grade modules, sequenced for clinical revision.`
                      : 'NCERT foundations, sequenced for concept-first revision.'}
                  </p>
                </div>
              </div>
              {mergedModules.length > 0 ? (
                <p
                  className="shrink-0 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400"
                  role="status"
                  aria-live="polite"
                >
                  {deferredSearch.trim()
                    ? `${filtered.length} of ${mergedModules.length} modules`
                    : `${mergedModules.length} modules`}
                </p>
              ) : null}
            </div>

            {mergedModules.length > 0 ? (
              <div className="relative mt-4">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && search) {
                      event.preventDefault();
                      setSearch('');
                    }
                  }}
                  placeholder="Search modules, topics, guidelines…"
                  aria-label="Filter modules"
                  autoComplete="off"
                  spellCheck={false}
                  className={cn(
                    'h-11 w-full rounded-full border bg-white pl-10 pr-24 text-base text-slate-800 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] duration-200 placeholder:text-slate-500 focus:outline-none sm:text-[13px] dark:bg-white/[0.05] dark:text-slate-100 dark:placeholder:text-slate-400',
                    isPg
                      ? 'border-indigo-950/[0.12] focus:border-indigo-700/50 focus:ring-4 focus:ring-indigo-600/[0.12] dark:border-indigo-200/[0.16] dark:focus:border-indigo-300/50 dark:focus:ring-indigo-300/[0.14]'
                      : 'border-slate-900/[0.09] focus:border-slate-400 focus:ring-4 focus:ring-slate-900/[0.05] dark:border-white/[0.1] dark:focus:border-white/25 dark:focus:ring-white/[0.07]',
                  )}
                />
                {search.trim() ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-2 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-lg border border-slate-900/[0.06] bg-white/80 px-2 py-1 text-[9.5px] font-semibold text-slate-500 transition-colors hover:text-slate-900 dark:border-white/[0.08] dark:bg-white/[0.06] dark:text-slate-400 dark:hover:text-white"
                  >
                    <X className="h-2.5 w-2.5" strokeWidth={2.4} aria-hidden="true" />
                    Clear
                  </button>
                ) : (
                  <span className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center gap-1 sm:inline-flex">
                    <kbd className="kbd">/</kbd>
                    <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500">to filter</span>
                  </span>
                )}
              </div>
            ) : null}
          </div>

          {/* Honest background-sync line — only while the request is in flight. */}
          {isFetching ? (
            <div
              className="h-0.5 w-full overflow-hidden bg-sky-500/10 dark:bg-sky-400/10"
              role="status"
              aria-label="Syncing module index"
            >
              <div className="sync-indeterminate h-full rounded-full bg-gradient-to-r from-sky-400 via-sky-500 to-sky-400" />
            </div>
          ) : null}

          {mergedModules.length === 0 ? (
            <DirectoryEmpty trackId={trackId} />
          ) : filtered.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <span className="mx-auto grid h-10 w-10 place-items-center rounded-full border border-slate-900/[0.07] bg-white/60 text-slate-400 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-slate-500">
                <Search className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <p className="mt-3 text-[12.5px] font-semibold text-slate-700 dark:text-slate-200">
                No module matches “{search}”.
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Try a topic, guideline name or Doppler term.
              </p>
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-3 inline-flex items-center gap-1 rounded-full border border-slate-900/[0.08] bg-white/70 px-3 py-1.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:text-slate-900 dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-slate-300 dark:hover:text-white"
              >
                Clear filter
              </button>
            </div>
          ) : (
            <div className={cn('space-y-2.5 sm:space-y-3', isPg ? 'p-3 sm:p-5' : 'p-2.5 sm:p-3.5')}>
              {filtered.map((module, index) => (
                <ModuleRow
                  key={module.id}
                  module={module}
                  number={moduleNumberOf(mergedModules, module.id)}
                  percent={Math.round(progressFor(module) * 100)}
                  searchTerm={deferredSearch}
                  theme={theme}
                  isPg={isPg}
                  index={index}
                  onOpen={openStudy}
                />
              ))}
            </div>
          )}
        </motion.section>
      </main>
    </motion.div>
  );
}

export default TrackModuleDirectoryPage;
