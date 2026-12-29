import { lazy, Suspense, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { ATLAS_PLATE_COUNT, plateOfTheDay } from '@/data/content/atlasMeta';
import { cn } from '@/lib/utils';

/** The heavy SVG plates load only when the atlas is first opened. */
const VisualAtlasDialog = lazy(() =>
  import('@/components/landing/VisualAtlasDialog').then((module) => ({ default: module.VisualAtlasDialog })),
);

interface AtlasThumb {
  label: string;
  /** Base pose + fan-out pose applied on group hover. */
  fan: string;
  tint: string;
  glyph: JSX.Element;
}

const THUMBS: readonly AtlasThumb[] = [
  {
    label: 'Fetal skull diameters',
    fan: '-rotate-6 group-hover:-translate-x-3 group-hover:-translate-y-1 group-hover:-rotate-12',
    tint: 'from-sky-50/95 to-white/90 dark:from-sky-400/15 dark:to-white/[0.04]',
    glyph: (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
        <circle cx="12" cy="12" r="7.4" stroke="currentColor" strokeWidth="1.4" />
        <path
          d="M4.6 12h14.8M12 4.6v14.8M7.2 7.2l9.6 9.6"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          opacity="0.65"
        />
      </svg>
    ),
  },
  {
    label: 'Pelvic planes',
    fan: 'z-10 group-hover:-translate-y-1.5',
    tint: 'from-teal-50/95 to-white/95 dark:from-teal-400/15 dark:to-white/[0.04]',
    glyph: (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
        <ellipse cx="12" cy="6.6" rx="8" ry="2.6" stroke="currentColor" strokeWidth="1.3" />
        <ellipse cx="12" cy="12" rx="6.4" ry="2.2" stroke="currentColor" strokeWidth="1.3" opacity="0.8" />
        <ellipse cx="12" cy="17.2" rx="4.8" ry="1.9" stroke="currentColor" strokeWidth="1.3" opacity="0.6" />
      </svg>
    ),
  },
  {
    label: 'Partograph 4-hour rule',
    fan: 'rotate-6 group-hover:translate-x-3 group-hover:-translate-y-1 group-hover:rotate-12',
    tint: 'from-indigo-50/95 to-white/90 dark:from-indigo-400/15 dark:to-white/[0.04]',
    glyph: (
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
        <path d="M4.5 19.5V4.5M4.5 19.5h15" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M6.5 16.5l4-4 3-3 4.5-4.5" stroke="#0d9488" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8 17l7.5-7.5" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" opacity="0.55" />
      </svg>
    ),
  },
];

/**
 * VisualAtlasCard
 * --------------------------------------------------------------------------
 * Landing entry point to the Visual Atlas. Three OBGYN mini-schematics fan out
 * on hover; the whole card opens a full-screen atlas of curated, high-yield
 * plates (anatomy, physiology, labour, obstetrics and oncology).
 */
export function VisualAtlasCard({ className }: { className?: string }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [everOpened, setEverOpened] = useState(false);
  const today = plateOfTheDay();

  const openAtlas = (): void => {
    setEverOpened(true);
    setOpen(true);
  };

  return (
    <>
      <GlassCard className={cn('flex h-full min-h-[176px] flex-col overflow-hidden', className)}>
        {/* Cool teal wash — mirrors the atlas plates. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_100%_at_100%_0%,rgba(0,137,123,0.13),transparent_62%),radial-gradient(65%_80%_at_0%_100%,rgba(66,133,244,0.07),transparent_60%)] dark:bg-[radial-gradient(80%_100%_at_100%_0%,rgba(45,212,191,0.14),transparent_62%),radial-gradient(65%_80%_at_0%_100%,rgba(66,133,244,0.07),transparent_60%)]"
        />
        <button
          type="button"
          onClick={openAtlas}
          aria-haspopup="dialog"
          aria-label={`Open the visual atlas — ${ATLAS_PLATE_COUNT} high-yield OBGYN schematics`}
          className="group relative flex h-full w-full flex-col rounded-3xl p-5 text-left transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00897B]/50"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.17em] text-[#00796B] dark:text-[#80CBC4]">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#00897B]/45 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#00897B]" />
              </span>
              VISUAL ATLAS
            </span>
            <span className="inline-flex shrink-0 items-center rounded-full border border-[#00897B]/18 bg-white/60 px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[#00796B] backdrop-blur-sm dark:border-[#80CBC4]/20 dark:bg-white/[0.05] dark:text-[#80CBC4]">
              {ATLAS_PLATE_COUNT} Schematics
            </span>
          </div>

          <div className="flex flex-1 items-center justify-center py-2 text-slate-500 dark:text-slate-300" aria-hidden="true">
            {THUMBS.map((thumb, index) => (
              <div
                key={thumb.label}
                title={thumb.label}
                className={cn(
                  'grid h-[4.35rem] w-[3.15rem] place-items-center rounded-2xl border border-white/85 bg-gradient-to-br shadow-[0_12px_26px_-18px_rgba(15,23,42,0.55),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-sm transition-all duration-300 ease-out-expo group-hover:shadow-[0_16px_30px_-18px_rgba(15,23,42,0.5)] motion-reduce:transition-none dark:border-white/10 dark:shadow-[0_12px_26px_-18px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.06)]',
                  thumb.tint,
                  index > 0 && '-ml-3.5',
                  thumb.fan,
                )}
              >
                {thumb.glyph}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="mr-1.5 font-mono text-[9px] font-semibold tracking-[0.14em] text-[#00796B] dark:text-[#80CBC4]">
                TODAY
              </span>
              {today.title}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#00897B]/18 bg-white/65 px-2.5 py-1 text-[10px] font-semibold text-[#00796B] shadow-[0_6px_14px_-10px_rgba(0,137,123,0.55)] backdrop-blur-sm transition-all duration-200 group-hover:border-[#00897B]/35 group-hover:bg-white dark:border-[#80CBC4]/20 dark:bg-white/[0.06] dark:text-[#80CBC4] dark:group-hover:bg-white/10">
              Open
              <ArrowUpRight
                className="h-3 w-3 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none"
                strokeWidth={2.4}
                aria-hidden="true"
              />
            </span>
          </div>
        </button>
      </GlassCard>

      {everOpened ? (
        <Suspense fallback={null}>
          <VisualAtlasDialog open={open} onClose={() => setOpen(false)} focusPlateId={today.id} />
        </Suspense>
      ) : null}
    </>
  );
}

export default VisualAtlasCard;
