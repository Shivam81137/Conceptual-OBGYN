import { useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { cn } from '@/lib/utils';
import { CLASSIC_PEARLS, PEARL_BY_ID } from '@/data/content/classicPearls';
import {
  initialiseRotation,
  loadRotation,
  nextPearl,
  saveRotation,
  type PearlRotationState,
} from '@/lib/pearlRotation';

/**
 * DailyPearlCard
 * ---------------------------------------------------------------------------
 * One classical, exam-accurate line per glance.
 *
 * The bank (`data/content/classicPearls.ts`) is rotated with a persisted shuffle-bag
 * (`lib/pearlRotation.ts`):
 *   · the first pearl of each day is stable across reloads;
 *   · the refresh button always draws an unseen line, right through the whole
 *     bank before anything repeats;
 *   · a pearl never appears twice in a row, and reloading no longer resets the
 *     card to the same line.
 */
export function DailyPearlCard({ className }: { className?: string }): JSX.Element {
  const [rotation, setRotation] = useState<PearlRotationState>(() =>
    initialiseRotation(CLASSIC_PEARLS, loadRotation(), new Date()),
  );

  /* Persist after render — the updater below stays pure (React StrictMode safe). */
  useEffect(() => {
    saveRotation(rotation);
  }, [rotation]);

  const pearl = PEARL_BY_ID.get(rotation.currentId) ?? CLASSIC_PEARLS[0];

  const advance = (): void => {
    setRotation((current) => nextPearl(CLASSIC_PEARLS, current, new Date()));
  };

  return (
    <GlassCard className={cn('flex h-full min-h-[176px] flex-col overflow-hidden p-5', className)}>
      {/* Warm pearl wash — keeps the card distinct without breaking the glass system. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_100%_at_100%_0%,rgba(52,168,83,0.12),transparent_62%),radial-gradient(65%_80%_at_0%_100%,rgba(66,133,244,0.08),transparent_60%)] dark:bg-[radial-gradient(80%_100%_at_100%_0%,rgba(52,168,83,0.14),transparent_62%),radial-gradient(65%_80%_at_0%_100%,rgba(66,133,244,0.07),transparent_60%)]"
      />

      <div className="relative flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.17em] text-[#00796B] dark:text-[#80CBC4]">
          <span className="relative flex h-2 w-2" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#34A853]/50 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[#34A853]" />
          </span>
          DAILY PEARL
        </span>
        <button
          type="button"
          onClick={advance}
          aria-label="Next classical pearl"
          className="group/next grid h-8 w-8 place-items-center rounded-full border border-slate-200/75 bg-white/70 text-slate-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-sm transition-all duration-150 hover:border-[#4285F4]/30 hover:bg-white hover:text-[#1A73E8] hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/40 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-400 dark:hover:border-white/20 dark:hover:bg-white/10 dark:hover:text-[#8AB4F8]"
        >
          <RotateCw
            className="h-3.5 w-3.5 transition-transform duration-500 group-hover/next:rotate-180 motion-reduce:transition-none"
            strokeWidth={1.6}
            aria-hidden="true"
          />
        </button>
      </div>

      <div className="relative mt-3 flex flex-1 items-start" role="status" aria-live="polite">
        <p
          key={pearl.id}
          title={pearl.text}
          className="pearl-enter line-clamp-3 text-[13.5px] font-medium leading-relaxed tracking-[-0.005em] text-slate-700 sm:text-sm dark:text-slate-200"
        >
          {pearl.text}
        </p>
      </div>

      <div className="relative mt-3 flex items-center justify-between gap-2">
        <span className="inline-flex w-fit items-center rounded-full border border-[#4285F4]/15 bg-[#4285F4]/[0.07] px-2.5 py-1 font-mono text-[9px] font-semibold tracking-[0.14em] text-[#1A73E8] dark:border-[#8AB4F8]/20 dark:bg-[#8AB4F8]/10 dark:text-[#8AB4F8]">
          {pearl.tag}
        </span>
        <span className="hidden font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400 sm:inline dark:text-slate-500">
          Refresh for next
        </span>
      </div>
    </GlassCard>
  );
}

export default DailyPearlCard;
