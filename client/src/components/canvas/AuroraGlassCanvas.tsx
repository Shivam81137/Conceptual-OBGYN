import { useEffect } from 'react';
import { motion, useAnimationFrame, useMotionValue, useSpring, type MotionValue } from 'framer-motion';
import { usePrefersReducedMotion } from '@/hooks/useEnvironment';
import { cn } from '@/lib/utils';

/**
 * AuroraGlassCanvas
 * ---------------------------------------------------------------------------
 * The living background: three ultra-soft radial meshes (medical blue, soft
 * surgical teal, warm lavender-rose) drifting on an infinite figure-8
 * Lissajous path (24s loop). The pointer shifts them in gentle opposite
 * parallax through springs, so the glass above visibly refracts a moving
 * field. A masked architectural dot matrix sits between the aurora and the
 * frosted veil — every glass card blurs those dots through `backdrop-filter`,
 * which is what makes the refraction legible.
 *
 * All motion is transform-only (compositor friendly) and fully skipped under
 * `prefers-reduced-motion`.
 */

const LOOP_SECONDS = 24;
const PARALLAX_X = 18;
const PARALLAX_Y = 12;

interface OrbSpec {
  key: string;
  color: string;
  className: string;
  ampX: number;
  ampY: number;
  phase: number;
  /** Multiplier for the opposite-parallax offset — larger reads as closer. */
  depth: number;
}

const ORBS: readonly OrbSpec[] = [
  {
    key: 'google-blue',
    color: '#B9D2FF',
    className: '-left-[14%] -top-[28%] h-[68vmax] w-[68vmax] blur-[72px] opacity-80 dark:opacity-[0.3]',
    ampX: 64,
    ampY: 42,
    phase: 0,
    depth: 1,
  },
  {
    key: 'google-teal',
    color: '#A7DFD6',
    className: 'right-[-16%] top-[-2%] h-[60vmax] w-[60vmax] blur-[76px] opacity-75 dark:opacity-[0.26]',
    ampX: 54,
    ampY: 58,
    phase: 2.1,
    depth: 0.7,
  },
  {
    key: 'soft-rose',
    color: '#F4D3E2',
    className: 'right-[4%] bottom-[-30%] h-[54vmax] w-[54vmax] blur-[80px] opacity-65 dark:opacity-[0.2]',
    ampX: 46,
    ampY: 52,
    phase: 3.1,
    depth: 0.85,
  },
  {
    key: 'google-green',
    color: '#D4EAC4',
    className: 'bottom-[-30%] left-[8%] h-[62vmax] w-[62vmax] blur-[80px] opacity-70 dark:opacity-[0.24]',
    ampX: 72,
    ampY: 40,
    phase: 4.2,
    depth: 1.3,
  },
];

interface AuroraOrbProps {
  spec: OrbSpec;
  parallaxX: MotionValue<number>;
  parallaxY: MotionValue<number>;
  reduceMotion: boolean;
}

function AuroraOrb({ spec, parallaxX, parallaxY, reduceMotion }: AuroraOrbProps): JSX.Element {
  const x = useMotionValue(Math.sin(spec.phase) * spec.ampX);
  const y = useMotionValue(Math.sin(spec.phase * 1.4) * spec.ampY);
  const omega = (2 * Math.PI) / LOOP_SECONDS;

  useAnimationFrame((time) => {
    if (reduceMotion || document.hidden) return;
    const t = time / 1000;
    /* Figure-8: x oscillates at ω, y at 2ω. */
    x.set(Math.sin(omega * t + spec.phase) * spec.ampX - parallaxX.get() * spec.depth);
    y.set(Math.sin(2 * omega * t + spec.phase * 0.7) * spec.ampY - parallaxY.get() * spec.depth);
  });

  return (
    <motion.div
      aria-hidden="true"
      className={cn('absolute rounded-full', spec.className)}
      style={{
        x,
        y,
        background: `radial-gradient(circle at center, ${spec.color} 0%, ${spec.color}00 72%)`,
      }}
    />
  );
}

export function AuroraGlassCanvas(): JSX.Element {
  const reduceMotion = usePrefersReducedMotion();
  const targetX = useMotionValue(0);
  const targetY = useMotionValue(0);
  const parallaxX = useSpring(targetX, { stiffness: 46, damping: 18, mass: 0.7 });
  const parallaxY = useSpring(targetY, { stiffness: 46, damping: 18, mass: 0.7 });

  useEffect(() => {
    /* Parallax is a fine-pointer nicety; touch scrolling must never pay for it. */
    if (reduceMotion || !window.matchMedia('(pointer: fine)').matches) return undefined;
    const onPointerMove = (event: PointerEvent): void => {
      const nx = (event.clientX / window.innerWidth - 0.5) * 2;
      const ny = (event.clientY / window.innerHeight - 0.5) * 2;
      targetX.set(nx * PARALLAX_X);
      targetY.set(ny * PARALLAX_Y);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [reduceMotion, targetX, targetY]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {ORBS.map((spec) => (
        <AuroraOrb
          key={spec.key}
          spec={spec}
          parallaxX={parallaxX}
          parallaxY={parallaxY}
          reduceMotion={reduceMotion}
        />
      ))}

      {/* Frosted refractive veil — soft alabaster daylight wash */}
      <div className="absolute inset-0 bg-gradient-to-b from-white/25 via-white/5 to-white/55 dark:from-[#070B14]/45 dark:via-[#070B14]/25 dark:to-[#070B14]/70" />

      {/* Editorial top spotlight + subtle vignette framing the content */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(60% 42% at 50% 0%, rgba(255,255,255,0.85), transparent 70%), radial-gradient(120% 90% at 50% 110%, rgba(15,23,42,0.06), transparent 60%)',
        }}
      />
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          backgroundImage:
            'radial-gradient(60% 42% at 50% 0%, rgba(66,133,244,0.12), transparent 70%), radial-gradient(120% 90% at 50% 110%, rgba(0,0,0,0.45), transparent 60%)',
        }}
      />

      {/* Architectural dot matrix: cards visibly blur these dots behind them. */}
      <div
        className="absolute inset-0 opacity-[0.14] dark:opacity-[0.09]"
        style={{
          backgroundImage: 'radial-gradient(#64748b 0.8px, transparent 0.8px)',
          backgroundSize: '24px 24px',
          maskImage: 'radial-gradient(ellipse at 50% 32%, black 28%, transparent 76%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 32%, black 28%, transparent 76%)',
        }}
      />

      {/* Fine paper grain keeps the glass surfaces tactile rather than flat. */}
      <div
        className="absolute inset-0 opacity-[0.04] mix-blend-multiply dark:opacity-[0.07] dark:mix-blend-screen"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  );
}

export default AuroraGlassCanvas;
