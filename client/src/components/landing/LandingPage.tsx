import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Search } from 'lucide-react';
import { Navbar } from '@/components/landing/Navbar';
import { TrackPortalCard, type TrackCardData } from '@/components/landing/TrackPortalCard';
import {
  BioluminescentTypewriter,
  OBGYN_PHRASES,
  type TypewriterPhrase,
} from '@/components/landing/BioluminescentTypewriter';
import { DailyPearlCard } from '@/components/landing/DailyPearlCard';
import { VisualAtlasCard } from '@/components/landing/VisualAtlasCard';
import { ObgynAiStudioCard } from '@/components/landing/ObgynAiStudioCard';
import { FoundersSection } from '@/components/landing/FoundersSection';
import { useAppStore } from '@/store/useAppStore';
import { usePrefersReducedMotion } from '@/hooks/useEnvironment';
import { withFilterTween } from '@/lib/motion';
import { ATLAS_PLATE_COUNT } from '@/data/content/atlasMeta';
import { modulesForTrack } from '@/data/studio';

const TRACK_CARDS: readonly TrackCardData[] = [
  {
    id: 'NEET_PG',
    index: '01',
    eyebrow: 'PG CLINICAL',
    title: 'PG',
    scope: 'Clinical vignettes, labor & staging.',
    href: '/pg',
    icon: 'stethoscope',
    widget: 'partograph',
    topics: ['Partograph', 'High-Risk OB', 'Oncology'],
    studioButtonText: 'Enter PG Studio',
    titleGradient:
      'bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-700 bg-clip-text text-transparent dark:from-white dark:via-indigo-100 dark:to-indigo-300',
    ringColor: 'rgba(79,70,229,0.42)',
    spotlightColor: 'rgba(99,102,241,0.12)',
    accentRgb: '79 70 229',
    accentBrightRgb: '165 180 252',
    accent2Rgb: '225 29 72',
    ctaFromRgb: '30 27 75',
    ctaMidRgb: '67 56 202',
    ctaToRgb: '109 40 217',
    ctaGlowRgb: '79 70 229',
  },
  {
    id: 'NEET_UG',
    index: '02',
    eyebrow: 'UG CORE',
    title: 'UG',
    scope: 'NCERT physiology & core concepts.',
    href: '/ug',
    icon: 'graduation',
    widget: 'hormonal',
    topics: ['Menstrual Axis', 'Gametogenesis', 'Placenta'],
    studioButtonText: 'Enter UG Studio',
    titleGradient:
      'bg-gradient-to-br from-slate-900 via-emerald-950 to-emerald-700 bg-clip-text text-transparent dark:from-white dark:via-emerald-100 dark:to-emerald-300',
    ringColor: 'rgba(16,185,129,0.42)',
    spotlightColor: 'rgba(20,184,166,0.12)',
    accentRgb: '5 150 105',
    accentBrightRgb: '110 231 183',
    accent2Rgb: '8 145 178',
    ctaFromRgb: '6 78 59',
    ctaMidRgb: '4 120 87',
    ctaToRgb: '15 118 110',
    ctaGlowRgb: '5 150 105',
  },
];

const PG_MODULE_COUNT = modulesForTrack('NEET_PG').length;

interface CascadeDivProps {
  /** Position in the entrance cascade (drives the stagger delay). */
  order: number;
  reduceMotion: boolean;
  className?: string;
  children: ReactNode;
}

/** One staggered cascade item: spring 260/24, scale 0.97 → 1, blur 6px → 0. */
function CascadeDiv({ order, reduceMotion, className, children }: CascadeDivProps): JSX.Element {
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.97, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
      transition={withFilterTween({ type: 'spring', stiffness: 260, damping: 24, delay: 0.04 + order * 0.07 })}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface SectionRuleProps {
  index: string;
  label: string;
  meta?: string;
}

/** A quiet editorial rule that separates the landing page into chapters. */
function SectionRule({ index, label, meta }: SectionRuleProps): JSX.Element {
  return (
    <div className="mb-4 flex items-center gap-3 px-0.5">
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-slate-200/70 bg-white/60 px-1.5 font-mono text-[9px] font-semibold tracking-[0.12em] text-slate-500 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400">
        {index}
      </span>
      <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <span className="h-px flex-1 bg-gradient-to-r from-slate-300/80 via-slate-200/60 to-transparent dark:from-white/15 dark:via-white/[0.06]" />
      {meta ? (
        <span className="hidden font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-slate-400 sm:inline dark:text-slate-500">
          {meta}
        </span>
      ) : null}
    </div>
  );
}

/**
 * LandingPage
 * ---------------------------------------------------------------------------
 * One bento workspace: the capsule navbar, an editorial header, two track
 * portals (tier 2), and two revision utilities (tier 3). Text stays
 * minimal — the layered glass, mini-widgets and spring physics carry the
 * richness. Keyboard: 1 → /ug, 2 → /pg, ⌘K → quick recall.
 */
export function LandingPage(): JSX.Element {
  const [activePhrase, setActivePhrase] = useState<TypewriterPhrase>(OBGYN_PHRASES[0]);
  const setSpotlightTrack = useAppStore((state) => state.setSpotlightTrack);
  const setCommandOpen = useAppStore((state) => state.setCommandOpen);
  const reduceMotion = usePrefersReducedMotion();

  /* Number-key shortcuts: 1 → UG, 2 → PG (ignored while typing in the ⌘K palette). */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === '1') setSpotlightTrack('NEET_UG');
      if (event.key === '2') setSpotlightTrack('NEET_PG');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setSpotlightTrack]);

  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <Navbar />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-8 pt-[calc(5rem_+_env(safe-area-inset-top))] sm:px-6 sm:pt-[calc(6rem_+_env(safe-area-inset-top))]">
        <div className="my-auto w-full">
          {/* ─── Flagship Bioluminescent Hero Header ──────────────────────────── */}
          <motion.header
            initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.97, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={withFilterTween({ type: 'spring', stiffness: 260, damping: 24, delay: 0.04 })}
            className="flex flex-col items-center text-center"
          >
            {/* Eyebrow pill — the live revision workspace marker */}
            <div className="inline-flex max-w-[92vw] items-center gap-2 rounded-full border border-white/75 bg-white/70 px-3 py-1.5 shadow-[0_10px_28px_-18px_rgba(15,23,42,0.4),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-xl sm:gap-2.5 sm:px-4 dark:border-white/10 dark:bg-white/[0.06] dark:shadow-none">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span
                  className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-40 motion-reduce:animate-none"
                  style={{ backgroundColor: activePhrase.dotColor }}
                />
                <span
                  className="relative inline-flex h-2 w-2 rounded-full"
                  style={{ backgroundColor: activePhrase.dotColor }}
                />
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-tight sm:text-sm">
                <span className="text-gradient font-display font-bold">Conceptual</span>
                <span className="font-display font-bold text-slate-800 dark:text-slate-100">OBGYN</span>
              </span>
              <span className="h-3 w-px bg-slate-300/80 dark:bg-white/20" aria-hidden="true" />
              <span className="truncate font-mono text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500 sm:text-[10px] dark:text-slate-400">
                UG · PG Revision
              </span>
            </div>

            {/* Flagship Typewriter (Heading + Subtitle) */}
            <div className="mt-5 w-full sm:mt-6">
              <BioluminescentTypewriter onPhraseChange={setActivePhrase} />
            </div>

            {/* ── ⌘K Quick Recall Search Bar in Hero ── */}
            <div className="mt-6 flex w-full justify-center px-1 sm:mt-7">
              <div className="group relative w-full max-w-xl rounded-full bg-gradient-to-r from-[#4285F4]/40 via-[#14B8A6]/30 to-[#6366F1]/40 p-px shadow-[0_18px_44px_-26px_rgba(37,99,235,0.5)] transition-shadow duration-300 hover:shadow-[0_24px_54px_-24px_rgba(37,99,235,0.58)] motion-reduce:transition-none">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  aria-label="Open search across all topics and modules (⌘K)"
                  className="flex h-12 w-full items-center justify-between gap-3 rounded-full border border-white/70 bg-white/85 px-2.5 backdrop-blur-2xl transition-colors duration-200 hover:bg-white/95 sm:h-[52px] sm:pl-3 dark:border-white/10 dark:bg-[#0F1423]/80 dark:hover:bg-[#0F1423]/90"
                >
                  <span className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#4285F4] to-[#0EA5A4] text-white shadow-[0_8px_16px_-8px_rgba(37,99,235,0.72),inset_0_1px_0_rgba(255,255,255,0.35)]">
                      <Search className="h-3.5 w-3.5 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none" strokeWidth={2.2} aria-hidden="true" />
                    </span>
                    <span className="truncate text-[13px] font-medium text-slate-500 sm:text-sm dark:text-slate-300">
                      <span className="sm:hidden">Search pearls &amp; protocols…</span>
                      <span className="hidden sm:inline">Search clinical pearls, protocols &amp; guidelines…</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] text-slate-400 dark:text-slate-500" aria-hidden="true">
                    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg border border-slate-200/80 bg-white/80 px-1.5 text-[10px] font-medium text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-400">
                      ⌘
                    </kbd>
                    <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg border border-slate-200/80 bg-white/80 px-1.5 text-[10px] font-medium text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.06)] dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-400">
                      K
                    </kbd>
                  </span>
                </button>
              </div>
            </div>

            {/* Quiet provenance strip — real counts from the bundled catalogue */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.15em] text-slate-400 sm:text-[9.5px] dark:text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1 w-1 rounded-full bg-[#4285F4]" aria-hidden="true" />
                {PG_MODULE_COUNT} clinical modules
              </span>
              <span className="h-3 w-px bg-slate-300/70 dark:bg-white/10" aria-hidden="true" />
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1 w-1 rounded-full bg-[#00897B]" aria-hidden="true" />
                {ATLAS_PLATE_COUNT} visual plates
              </span>
              <span className="hidden h-3 w-px bg-slate-300/70 sm:block dark:bg-white/10" aria-hidden="true" />
              <span className="hidden items-center gap-1.5 sm:inline-flex">
                <span className="h-1 w-1 rounded-full bg-[#34A853]" aria-hidden="true" />
                AI studio included
              </span>
            </div>
          </motion.header>

          {/* ─── Track portal cards ──────────────────────────────────────── */}
          <section aria-label="Study tracks" className="mt-9 sm:mt-10">
            <SectionRule index="01" label="Choose your track" meta="02 workspaces" />
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:items-stretch md:gap-6">
              {TRACK_CARDS.map((card) => (
                <div key={card.id} className="w-full min-w-0">
                  <TrackPortalCard data={card} />
                </div>
              ))}
            </div>
          </section>

          {/* ─── Flagship OBGYN AI Studio Composer ──────────────────────── */}
          <CascadeDiv order={3} reduceMotion={reduceMotion} className="my-8 w-full sm:my-9">
            <ObgynAiStudioCard className="w-full" />
          </CascadeDiv>

          {/* ─── Revision utilities ──────────────────────────────────────── */}
          <section aria-label="Today's revision">
            <SectionRule index="02" label="Today's revision" meta="Pearl · Atlas" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <CascadeDiv order={4} reduceMotion={reduceMotion} className="min-w-0">
                <DailyPearlCard />
              </CascadeDiv>
              <CascadeDiv order={5} reduceMotion={reduceMotion} className="min-w-0">
                <VisualAtlasCard />
              </CascadeDiv>
            </div>
          </section>
        </div>
      </main>

      <motion.footer
        initial={reduceMotion ? false : { opacity: 0, y: 6, filter: 'blur(4px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={withFilterTween({ type: 'spring', stiffness: 260, damping: 24, delay: 0.44 })}
        className="px-4 pb-[calc(1.5rem_+_env(safe-area-inset-bottom))] pt-2 sm:px-6"
      >
        <FoundersSection />

        <div className="mx-auto mt-6 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-full border border-white/70 bg-white/55 px-4 py-2 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400 shadow-[0_12px_30px_-22px_rgba(15,23,42,0.4)] backdrop-blur-xl sm:mt-7 sm:text-[9.5px] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34A853] shadow-[0_0_0_3px_rgba(52,168,83,0.14)]" aria-hidden="true" />
            Offline-ready PWA
          </span>
          <span className="h-3 w-px bg-slate-300/70 dark:bg-white/10" aria-hidden="true" />
          <span className="inline-flex items-center gap-1.5">
            Press
            <kbd className="inline-flex h-4 min-w-4 items-center justify-center rounded border border-slate-200/80 bg-white/80 px-1 text-[9px] font-semibold text-slate-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-400">
              1
            </kbd>
            UG
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <kbd className="inline-flex h-4 min-w-4 items-center justify-center rounded border border-slate-200/80 bg-white/80 px-1 text-[9px] font-semibold text-slate-500 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-400">
              2
            </kbd>
            PG
          </span>
        </div>
      </motion.footer>
    </div>
  );
}

export default LandingPage;
