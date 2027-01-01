import { useRef } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';
import { ArrowRight, GraduationCap, Stethoscope, type LucideIcon } from 'lucide-react';
import { SheenSweep } from '@/components/ui/GlassCard';
import { usePrefersReducedMotion, useMediaQuery } from '@/hooks/useEnvironment';
import { cn } from '@/lib/utils';
import { interceptNavigation } from '@/lib/router';
import type { TrackId } from '@/types/tracks';

export interface TrackCardData {
  id: TrackId;
  title: string;
  scope: string;
  href: string;
  /** Which animated diagram artwork fills the card's art stage. */
  art: 'partograph' | 'cycle';
  icon: 'stethoscope' | 'graduation';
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

/** The partograph curve, shared by the stroke, its area fill and the traveller. */
const PARTOGRAPH_PATH =
  'M 24 186 C 130 184, 190 158, 268 116 C 346 74, 438 50, 536 42';
/** The LH-surge wave woven under the UG cycle ring. */
const SURGE_PATH =
  'M -6 196 C 70 196, 96 196, 124 158 C 152 120, 184 118, 210 156 C 232 188, 262 196, 306 182 C 356 166, 420 168, 566 150';

/**
 * PG artwork — a partograph curve as pure art: the dilatation line draws
 * itself across faint alert/action guides and soft rings, a glowing point
 * travels it, then the trace rests and redraws. No axes, no labels.
 */
function PartographArt(): JSX.Element {
  return (
    <svg
      viewBox="0 0 560 220"
      preserveAspectRatio="xMidYMid slice"
      className="track-art-svg absolute inset-0 h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="pg-curve" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" style={{ stopColor: 'rgb(var(--track-accent-2-rgb))' }} />
          <stop offset="55%" style={{ stopColor: 'rgb(var(--track-accent-rgb))' }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--track-accent-bright-rgb))' }} />
        </linearGradient>
        <linearGradient id="pg-area" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" style={{ stopColor: 'rgb(var(--track-accent-rgb))', stopOpacity: 0.12 }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--track-accent-rgb))', stopOpacity: 0 }} />
        </linearGradient>
        <radialGradient id="pg-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" style={{ stopColor: 'rgb(var(--track-accent-rgb))', stopOpacity: 0.18 }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--track-accent-rgb))', stopOpacity: 0 }} />
        </radialGradient>
      </defs>

      {/* Soft rings dissolving into the top-right light */}
      <circle cx="452" cy="64" r="96" fill="url(#pg-glow)" />
      <g fill="none" style={{ stroke: 'rgb(var(--track-accent-rgb))' }}>
        <circle cx="452" cy="64" r="84" strokeOpacity="0.1" strokeWidth="1" />
        <circle
          cx="452"
          cy="64"
          r="58"
          strokeOpacity="0.16"
          strokeWidth="1"
          strokeDasharray="2 7"
          className="track-art-ring"
          style={{ transformOrigin: '452px 64px' }}
        />
        <circle cx="452" cy="64" r="34" strokeOpacity="0.2" strokeWidth="1" />
      </g>

      {/* Alert / action guides — whispers, not a chart */}
      <g fill="none" strokeWidth="1.2" strokeDasharray="5 8" className="track-art-guides">
        <path d="M 150 204 L 430 26" style={{ stroke: 'rgb(var(--track-accent-rgb))' }} strokeOpacity="0.22" />
        <path d="M 252 204 L 532 26" style={{ stroke: 'rgb(var(--track-accent-2-rgb))' }} strokeOpacity="0.16" />
      </g>

      {/* Area wash + resting trace + the drawing trace */}
      <path d={`${PARTOGRAPH_PATH} L 536 220 L 24 220 Z`} fill="url(#pg-area)" />
      <path
        d={PARTOGRAPH_PATH}
        fill="none"
        stroke="url(#pg-curve)"
        strokeOpacity="0.28"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d={PARTOGRAPH_PATH}
        fill="none"
        stroke="url(#pg-curve)"
        strokeWidth="3.5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={100}
        className="track-art-draw"
      />

      {/* Milestones twinkling along the curve */}
      <g style={{ fill: 'rgb(var(--track-accent-rgb))' }}>
        <circle cx="130" cy="179" r="3" className="track-art-twinkle" />
        <circle cx="268" cy="116" r="3.5" className="track-art-twinkle track-art-delay-1" />
        <circle cx="400" cy="64" r="3" className="track-art-twinkle track-art-delay-2" />
      </g>

      {/* Arrival pulse where the curve lands */}
      <circle
        cx="536"
        cy="42"
        r="7"
        fill="none"
        strokeWidth="1.5"
        className="track-art-pulse"
        style={{ stroke: 'rgb(var(--track-accent-2-rgb))' }}
      />
      <circle cx="536" cy="42" r="4" style={{ fill: 'rgb(var(--track-accent-2-rgb))' }} />

    </svg>
  );
}

/**
 * UG artwork — the menstrual cycle as an orrery: a ring with orbiting dots,
 * a breathing follicle at its heart, an ovulation pulse at the top, and the
 * LH-surge wave flowing beneath. No labels, just the rhythm.
 */
function CycleArt(): JSX.Element {
  return (
    <svg
      viewBox="0 0 560 220"
      preserveAspectRatio="xMidYMid slice"
      className="track-art-svg absolute inset-0 h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="ug-ring" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" style={{ stopColor: 'rgb(var(--track-accent-rgb))' }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--track-accent-2-rgb))' }} />
        </linearGradient>
        <radialGradient id="ug-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" style={{ stopColor: 'rgb(var(--track-accent-rgb))', stopOpacity: 0.3 }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--track-accent-rgb))', stopOpacity: 0 }} />
        </radialGradient>
        <radialGradient id="ug-follicle" cx="38%" cy="34%" r="72%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="45%" style={{ stopColor: 'rgb(var(--track-accent-bright-rgb))' }} />
          <stop offset="100%" style={{ stopColor: 'rgb(var(--track-accent-rgb))' }} />
        </radialGradient>
      </defs>

      <circle cx="408" cy="104" r="112" fill="url(#ug-glow)" />

      {/* LH-surge wave flowing beneath the ring */}
      <path
        d={SURGE_PATH}
        fill="none"
        stroke="url(#ug-ring)"
        strokeOpacity="0.26"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d={SURGE_PATH}
        fill="none"
        stroke="url(#ug-ring)"
        strokeWidth="3.5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={100}
        className="track-art-draw track-art-draw-slow"
      />

      {/* The cycle ring and its counter-rotating inner ring */}
      <circle cx="408" cy="104" r="74" fill="none" stroke="url(#ug-ring)" strokeOpacity="0.55" strokeWidth="2" />
      <circle
        cx="408"
        cy="104"
        r="52"
        fill="none"
        strokeWidth="1.2"
        strokeDasharray="2 7"
        className="track-art-ring track-art-ring-reverse"
        style={{ stroke: 'rgb(var(--track-accent-rgb))', transformOrigin: '408px 104px' }}
        strokeOpacity="0.35"
      />

      {/* Orbiting dots — the cycle turning */}
      <g className="track-art-orbit" style={{ transformOrigin: '408px 104px' }}>
        <circle cx="408" cy="30" r="5" style={{ fill: 'rgb(var(--track-accent-rgb))' }} />
        <circle cx="472" cy="141" r="3.5" style={{ fill: 'rgb(var(--track-accent-2-rgb))' }} opacity="0.8" />
        <circle cx="344" cy="141" r="3" style={{ fill: 'rgb(var(--track-accent-bright-rgb))' }} opacity="0.9" />
      </g>

      {/* Ovulation pulse at the top of the ring */}
      <circle
        cx="408"
        cy="30"
        r="8"
        fill="none"
        strokeWidth="1.5"
        className="track-art-pulse"
        style={{ stroke: 'rgb(var(--track-accent-rgb))' }}
      />

      {/* The breathing follicle at the heart */}
      <circle cx="408" cy="104" r="17" fill="url(#ug-follicle)" className="track-art-follicle" />
      <circle cx="408" cy="104" r="5.5" fill="#ffffff" opacity="0.92" />

      {/* Quiet stars */}
      <g style={{ fill: 'rgb(var(--track-accent-rgb))' }}>
        <circle cx="96" cy="52" r="2.5" className="track-art-twinkle" />
        <circle cx="196" cy="84" r="2" className="track-art-twinkle track-art-delay-1" />
        <circle cx="140" cy="118" r="1.8" className="track-art-twinkle track-art-delay-2" />
        <circle cx="516" cy="180" r="2.2" className="track-art-twinkle track-art-delay-1" />
      </g>
    </svg>
  );
}

/**
 * TrackPortalCard
 * ---------------------------------------------------------------------------
 * One track, one piece of living diagram art, one action. The card is a
 * gallery piece rather than a dashboard tile: an animated SVG artwork
 * (partograph curve for PG, cycle orrery for UG) fills a fixed-height stage,
 * then the track title, a single descriptor line, and the Enter Studio CTA.
 * No chips, stats or graph widgets — the art carries the identity.
 *
 * The entire card is a link to its track studio; the CTA is its visual anchor.
 * Colours derive from RGB tokens passed by the landing page, so PG
 * (indigo/rose) and UG (emerald/teal) share one structure with distinct
 * identities in light and dark themes. Tilt + spotlight follow the pointer
 * on fine pointers; all animation is transform/opacity/stroke only, sits in
 * a fixed-height stage (zero layout shift), and stills under
 * `prefers-reduced-motion`.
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
        'min-h-[392px] p-5 sm:min-h-[416px] sm:p-6',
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

      {/* ─── Content ────────────────────────────────────────────────────── */}
      <div className="relative z-10 flex h-full flex-col">
        {/* Art stage — fixed height, so the animation can never shift layout */}
        <div className="track-art-stage relative h-[168px] shrink-0 overflow-hidden rounded-[24px] sm:h-[192px]" aria-hidden="true">
          {data.art === 'cycle' ? (
            <CycleArt />
          ) : (
            <PartographArt />
          )}
          <span
            className={cn(
              'track-art-dot',
              data.art === 'cycle' ? 'track-art-dot-ug' : 'track-art-dot-pg',
            )}
            style={
              reduceMotion
                ? data.art === 'cycle'
                  ? { left: '37.5%', top: '71%' }
                  : { left: '71%', top: '29%' }
                : undefined
            }
          />
          <span className="track-card-icon absolute left-4 top-4 grid h-10 w-10 place-items-center rounded-2xl backdrop-blur-md sm:h-11 sm:w-11">
            <TrackIcon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
        </div>

        {/* Title + the one descriptor line */}
        <div className="mt-6 px-1 sm:mt-7">
          <h2
            className={cn(
              'font-display text-[clamp(2.6rem,6.5vw,3.45rem)] font-bold leading-[0.88] tracking-[-0.055em]',
              data.titleGradient,
            )}
          >
            {data.title}
          </h2>
          <p className="mt-2.5 max-w-[34ch] text-[13px] leading-relaxed text-slate-600 sm:text-sm dark:text-slate-300">
            {data.scope}
          </p>
        </div>

        <div className="flex-1" aria-hidden="true" />

        {/* The one action */}
        <motion.span
          whileTap={reduceMotion ? undefined : { scale: 0.985 }}
          className="track-card-cta mt-7 inline-flex h-12 w-full items-center justify-between overflow-hidden rounded-full pl-6 pr-2 text-[13px] font-semibold tracking-[-0.01em] text-white sm:text-sm"
        >
          <span className="relative z-10 whitespace-nowrap">{data.studioButtonText}</span>
          <span className="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-inset ring-white/25 transition-all duration-300 group-hover:translate-x-1 group-hover:bg-white/25 motion-reduce:transition-none">
            <ArrowRight className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
          </span>
        </motion.span>
      </div>
    </motion.a>
  );
}

export default TrackPortalCard;
