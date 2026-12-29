import type { TrackId } from '@/types/tracks';
import type { StudioTrackTheme } from '@/data/studio/types';

export const STUDIO_TRACK_THEME: Record<TrackId, StudioTrackTheme> = {
  NEET_UG: {
    slug: 'ug',
    label: 'UG',
    title: 'Revision Studio',
    eyebrow: 'UG',
    subtitle: 'NCERT physiology and embryology, distilled to causal chains.',
    gradient: 'from-emerald-500 to-teal-500',
    gradientText: 'from-emerald-600 to-teal-500 dark:from-emerald-300 dark:to-teal-300',
    tint: 'bg-emerald-500/[0.08]',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-500/30',
    ring: 'stroke-emerald-500',
    dot: 'bg-emerald-500',
    chart: '#10B981',
  },
  NEET_PG: {
    slug: 'pg',
    label: 'PG',
    title: 'Clinical Vault',
    eyebrow: 'PG',
    subtitle:
      'Guideline-grade clinical revision — serology, Doppler staging, delivery timing and examiner traps, sequenced module by module.',
    /* Deep ink-navy into indigo: a restrained, professional vault palette.
       Brass accents are layered in the PG directory styles (index.css). */
    gradient: 'from-indigo-950 via-indigo-900 to-indigo-700',
    gradientText: 'from-indigo-950 to-indigo-700 dark:from-indigo-100 dark:to-indigo-300',
    tint: 'bg-indigo-500/[0.07]',
    text: 'text-indigo-900 dark:text-indigo-200',
    border: 'border-indigo-900/20 dark:border-indigo-300/25',
    ring: 'stroke-indigo-800 dark:stroke-indigo-300',
    dot: 'bg-indigo-800 dark:bg-indigo-300',
    chart: '#312E81',
  },
};
