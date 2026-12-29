import { useMemo, useRef } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';
import { ArrowRight, Clock3, GraduationCap, Layers, Stethoscope, type LucideIcon } from 'lucide-react';
import { SheenSweep } from '@/components/ui/GlassCard';
import { HormonalPulseWidget, PartographWidget } from '@/components/landing/TrackWidgets';
import { modulesForTrack } from '@/data/studio';
import { usePrefersReducedMotion, useMediaQuery } from '@/hooks/useEnvironment';
import { cn } from '@/lib/utils';
import { interceptNavigation } from '@/lib/router';
import type { TrackId } from '@/types/tracks';

export interface TrackCardData {
  id: TrackId;
  /** Editorial index printed beside the title rule — "01", "02". */
  index: string;
  eyebrow: string;
  title: string;
  scope: string;
  href: string;
  widget: 'hormonal' | 'partograph';
  icon: 'stethoscope' | 'graduation';
  topics: readonly string[];
  studioButtonText: string;
  /** Gradient classes applied to the large track monogram. */
  titleGradient: string;
  /** Pointer spotlight fill + ring hairline colours. */
  ringColor: string;
  spotlightColor: string;
  /** RGB triplets (space-separated) driving the card's surface and CTA theme. */
  accentRgb: string;
  accentBrightRgb: string;
  accent2Rgb: string;
  ctaFromRgb: string;
  ctaMidRgb: string;
  ctaToRgb: string;
  ctaGlowRgb: string;
}

export interface TrackPortalCardProps {
  data: TrackCardData;
}

const TRACK_ICONS: Record<TrackCardData['icon'], LucideIcon> = {
  stethoscope: Stethoscope,
  graduation: GraduationCap,
};

type TrackThemeStyle = CSSProperties & Record<`--${string}`, string | number>;

/** Max tilt in degrees — enough to feel dimensional, never enough to hurt reading. */
const TILT = 3.5;

/**
 * TrackPortalCard
 * ---------------------------------------------------------------------------
 * A precision clinical console rather than a marketing tile.
 *
 * Layers, back to front:
 *   1. a themed glass surface (tinted radial washes + crisp inner highlight);
 *   2. a chromatic hairline border + subtle clinical dot-grid;
 *   3. aurora blooms that breathe on hover;
 *   4. a pointer-tracked spotlight plus a matching hairline ring;
 *   5. an oversized, accent-tinted ghost monogram anchoring the lower right;
 *   6. the content column — emblem + eyebrow and live trace widget, editorial
 *      title block, coverage chips, module stat, and the themed action button.
 *
 * The entire card is a link to its track studio; the CTA is its visual anchor.
 *
 * Every colour is derived from four RGB tokens passed by the landing page, so
 * the PG (indigo/rose) and UG (emerald/teal) cards share one structure but each
 * carries a distinct identity in light and dark themes.
 *
 * Interaction: the card tilts toward the cursor on a damped spring, the
 * spotlight follows the pointer, and both are disabled for coarse pointers and
 * `prefers-reduced-motion`. Nothing animates continuously, so the card is
 * cheap to paint and never distracts from the content.
 */
export function TrackPortalCard({ data }: TrackPortalCardProps): JSX.Element {
  const cardRef = useRef<HTMLAnchorElement | null>(null);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const spotlightOpacity = useSpring(0, { stiffness: 260, damping: 30 });
  const rotateX = useSpring(0, { stiffness: 210, damping: 24 });
  const rotateY = useSpring(0, { stiffness: 210, damping: 24 });

  const reduceMotion = usePrefersReducedMotion();
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const interactive = finePointer && !reduceMotion;

  const spotlight = useMotionTemplate`radial-gradient(340px circle at ${pointerX}px ${pointerY}px, ${data.spotlightColor}, transparent 70%)`;
  const ring = useMotionTemplate`radial-gradient(320px circle at ${pointerX}px ${pointerY}px, ${data.ringColor}, transparent 72%)`;

  const moduleCount = useMemo(() => modulesForTrack(data.id).length, [data.id]);
  const TrackIcon = TRACK_ICONS[data.icon];

  const themeStyle: TrackThemeStyle = {
    '--track-accent-rgb': data.accentRgb,
    '--track-accent-bright-rgb': data.accentBrightRgb,
    '--track-accent-2-rgb': data.accent2Rgb,
    '--track-cta-from-rgb': data.ctaFromRgb,
    '--track-cta-mid-rgb': data.ctaMidRgb,
    '--track-cta-to-rgb': data.ctaToRgb,
    '--track-cta-glow-rgb': data.ctaGlowRgb,
  };

  const trackPointer = (event: ReactPointerEvent<HTMLAnchorElement>): void => {
    if (!interactive) return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    pointerX.set(x);
    pointerY.set(y);
    rotateY.set(((x / rect.width) - 0.5) * TILT * 2);
    rotateX.set((0.5 - y / rect.height) * TILT * 2);
  };

  const resetPointer = (): void => {
    spotlightOpacity.set(0);
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.a
      ref={cardRef}
      href={data.href}
      onClick={(event) => interceptNavigation(event, data.href)}
      onPointerMove={trackPointer}
      onPointerEnter={() => {
        if (interactive) spotlightOpacity.set(1);
      }}
      onPointerLeave={resetPointer}
      aria-label={`Enter ${data.title} Studio`}
      style={interactive ? { ...themeStyle, rotateX, rotateY, transformPerspective: 1400 } : themeStyle}
      className={cn(
        'track-card group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-[30px] text-left',
        'min-h-[356px] p-5 sm:min-h-[376px] sm:p-7 md:p-8',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-[#8AB4F8] dark:focus-visible:ring-offset-slate-950',
      )}
    >
      <SheenSweep />

      {/* ─── Top specular catch-light ───────────────────────────────────── */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/90 to-transparent dark:via-white/15"
      />

      {/* ─── Atmosphere ─────────────────────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="track-aurora-a pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full blur-3xl"
      />
      <div
        aria-hidden="true"
        className="track-aurora-b pointer-events-none absolute -bottom-32 -left-24 h-72 w-72 rounded-full blur-3xl"
      />
      <div aria-hidden="true" className="track-card-grid pointer-events-none absolute inset-0" />

      {/* ─── Chromatic hairline border ──────────────────────────────────── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[30px] p-px opacity-55 transition-opacity duration-300 group-hover:opacity-95 motion-reduce:transition-none"
        style={{
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          maskComposite: 'exclude',
        }}
      >
        <div className="track-card-hairline h-full w-full rounded-[29px]" />
      </div>

      {/* ─── Pointer spotlight + ring ───────────────────────────────────── */}
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[30px]"
        style={{ background: spotlight, opacity: spotlightOpacity }}
      />
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[30px]"
        style={{
          background: ring,
          opacity: spotlightOpacity,
          padding: '1px',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMaskComposite: 'xor',
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          maskComposite: 'exclude',
        }}
      />

      {/* ─── Ghost monogram ─────────────────────────────────────────────── */}
      <span
        aria-hidden="true"
        className="track-card-monogram pointer-events-none absolute -bottom-14 -right-3 select-none font-display text-[10.5rem] font-bold leading-[0.72] tracking-[-0.08em] sm:text-[13rem]"
      >
        {data.title}
      </span>

      {/* ─── Content ────────────────────────────────────────────────────── */}
      <div className="relative z-10 flex h-full flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span className="track-card-icon grid h-10 w-10 shrink-0 place-items-center rounded-2xl sm:h-11 sm:w-11">
              <TrackIcon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="track-eyebrow inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-2.5 py-1 font-mono text-[9.5px] font-semibold tracking-[0.16em] sm:px-3 sm:py-1.5 sm:text-[10.5px]">
              <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                <span className="track-badge-ping absolute inline-flex h-full w-full animate-ping rounded-full opacity-70 motion-reduce:animate-none" />
                <span className="track-badge-dot relative inline-flex h-1.5 w-1.5 rounded-full" />
              </span>
              {data.eyebrow}
            </span>
          </div>

          <div className="hidden shrink-0 transition-transform duration-500 ease-out-expo group-hover:-translate-y-1 group-hover:scale-[1.03] motion-reduce:transition-none lg:block">
            {data.widget === 'hormonal' ? <HormonalPulseWidget /> : <PartographWidget />}
          </div>
        </div>

        {/* Title block */}
        <div className="mt-5 sm:mt-6">
          <div className="flex items-center gap-2.5">
            <span className="track-index inline-flex h-5 items-center rounded-md px-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em]">
              {data.index}
            </span>
            <span className="h-px flex-1 bg-gradient-to-r from-slate-300/90 via-slate-200/60 to-transparent dark:from-white/20 dark:via-white/5" />
            <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.22em] text-slate-400 dark:text-slate-500">
              Track
            </span>
          </div>

          <h2
            className={cn(
              'mt-3 font-display text-[clamp(2.6rem,6.5vw,3.45rem)] font-bold leading-[0.88] tracking-[-0.055em]',
              data.titleGradient,
            )}
          >
            {data.title}
          </h2>
          <p className="mt-2.5 max-w-[34ch] text-[13px] leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
            {data.scope}
          </p>
        </div>

        {/* Coverage */}
        <div className="mt-5 sm:mt-6">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
              Coverage
            </span>
            <span className="h-px flex-1 bg-slate-200/70 dark:bg-white/10" />
            <span className="font-mono text-[9px] tabular-nums text-slate-400 dark:text-slate-500">
              {String(data.topics.length).padStart(2, '0')} areas
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {data.topics.map((topic) => (
              <span key={topic} className="track-chip">
                <span className="track-badge-dot h-1 w-1 rounded-full" aria-hidden="true" />
                {topic}
              </span>
            ))}
          </div>
        </div>

        <div className="flex-1" aria-hidden="true" />

        {/* Footer */}
        <div className="relative mt-6 border-t border-slate-900/[0.06] pt-4 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="track-stat inline-flex shrink-0 items-center gap-2.5 rounded-2xl px-2.5 py-2">
              <span className="track-stat-icon grid h-8 w-8 place-items-center rounded-xl">
                {moduleCount === 0 ? (
                  <Clock3 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Layers className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                )}
              </span>
              <span className="flex flex-col leading-none">
                {moduleCount === 0 ? (
                  <>
                    <span className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-200">
                      In curation
                    </span>
                    <span className="mt-1 font-mono text-[8.5px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                      Catalogue expanding
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-display text-[17px] font-bold leading-none tabular-nums text-slate-900 dark:text-white">
                      {moduleCount}
                    </span>
                    <span className="mt-1 font-mono text-[8.5px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                      {moduleCount === 1 ? 'Curated module' : 'Curated modules'}
                    </span>
                  </>
                )}
              </span>
            </span>

            <motion.span
              whileTap={reduceMotion ? undefined : { scale: 0.985 }}
              className="track-card-cta inline-flex h-11 w-full items-center justify-between overflow-hidden rounded-full pl-5 pr-1.5 text-[12.5px] font-semibold tracking-[-0.01em] text-white sm:ml-auto sm:w-auto sm:min-w-[200px] sm:text-[13px]"
            >
              <span className="relative z-10 flex-1 whitespace-nowrap pr-2 text-center">{data.studioButtonText}</span>
              <span className="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-inset ring-white/25 transition-all duration-300 group-hover:translate-x-0.5 group-hover:bg-white/25 motion-reduce:transition-none">
                <ArrowRight className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
              </span>
            </motion.span>
          </div>
        </div>
      </div>
    </motion.a>
  );
}

export default TrackPortalCard;
