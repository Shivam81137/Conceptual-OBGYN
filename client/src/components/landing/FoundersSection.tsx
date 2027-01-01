import { useState } from 'react';

/**
 * FoundersSection
 * ---------------------------------------------------------------------------
 * Ownership and academic leadership for the platform: the two co-founders are
 * presented with equal weight inside matching profile cards — circular portrait
 * with a quiet champagne-gold ring, the Co-Founder designation, a serif name,
 * and the institutional affiliation as secondary text. The palette stays
 * restrained: navy ink, a single teal accent on the headline, champagne gold
 * for the designation and portrait ring. No badges, credentials or
 * institutional endorsements are implied beyond what is verified.
 *
 * NOTE: The affiliation shown on each card is the founder's own institution.
 * It is not a statement that the platform is affiliated with or endorsed by
 * GSVM Medical College.
 */

interface Founder {
  id: string;
  greeting: string;
  given: string;
  family: string;
  initials: string;
  role: string;
  institution: string;
  photo: string;
}

const FOUNDERS: readonly Founder[] = [
  {
    id: 'bandana-sharma',
    greeting: 'Dr.',
    given: 'Bandana',
    family: 'Sharma',
    initials: 'BS',
    role: 'Co-Founder',
    institution: 'GSVM Medical College, Kanpur',
    photo: '/doctors/dr-bandana-sharma.webp',
  },
  {
    id: 'pavika-lal',
    greeting: 'Dr.',
    given: 'Pavika',
    family: 'Lal',
    initials: 'PL',
    role: 'Co-Founder',
    institution: 'GSVM Medical College, Kanpur',
    photo: '/doctors/dr-pavika-lal.webp',
  },
];

function FounderCard({ founder }: { founder: Founder }): JSX.Element {
  const [photoFailed, setPhotoFailed] = useState(false);
  const fullName = `${founder.greeting} ${founder.given} ${founder.family}`;

  return (
    <article className="group relative flex h-full flex-col items-center rounded-[1.3rem] border border-slate-200/80 bg-white/70 px-5 pb-6 pt-6 text-center shadow-[0_18px_44px_-32px_rgba(15,23,42,0.38),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-xl transition-[transform,box-shadow,border-color,background-color] duration-300 ease-out hover:-translate-y-1 hover:border-[#b08d4f]/45 hover:bg-white/85 hover:shadow-[0_26px_54px_-30px_rgba(15,23,42,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] motion-reduce:transform-none motion-reduce:transition-none dark:border-white/[0.08] dark:bg-white/[0.04] dark:shadow-[0_24px_56px_-34px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:border-[#e0c48f]/35 dark:hover:bg-white/[0.055]">
      {/* ── Circular portrait with subtle double border ─────────────── */}
      <div className="relative h-24 w-24 shrink-0">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[5px] rounded-full border border-[#b08d4f]/35 transition-colors duration-300 group-hover:border-[#b08d4f]/75 motion-reduce:transition-none dark:border-[#e0c48f]/25 dark:group-hover:border-[#e0c48f]/60"
        />
        <span className="relative block h-full w-full overflow-hidden rounded-full border border-white/90 bg-[#eef1f4] shadow-[0_10px_22px_-14px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/[0.06] dark:border-white/15 dark:bg-[#1b2438] dark:ring-white/10">
          {/* Fallback monogram if the portrait cannot load */}
          <span
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center font-serif text-lg italic leading-none text-[#121a33]/35 dark:text-white/30"
          >
            {founder.initials}
          </span>
          {photoFailed ? null : (
            <img
              src={founder.photo}
              alt={`Portrait of ${fullName}`}
              width={480}
              height={480}
              loading="lazy"
              decoding="async"
              onError={() => setPhotoFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-[center_22%] transition-transform duration-500 ease-out group-hover:scale-[1.045] motion-reduce:transform-none motion-reduce:transition-none"
            />
          )}
        </span>
      </div>

      {/* ── Co-Founder designation ──────────────────────────────────── */}
      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#b08d4f]/40 bg-[#b08d4f]/[0.09] px-2.5 py-[3px] font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-[#86662f] dark:border-[#e0c48f]/30 dark:bg-[#e0c48f]/[0.1] dark:text-[#ead6a7]">
        <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#b08d4f] dark:bg-[#e0c48f]" />
        {founder.role}
      </span>

      {/* ── Name ────────────────────────────────────────────────────── */}
      <h3 className="mt-2.5 font-serif text-[1.5rem] leading-[1.15] tracking-[-0.01em] text-[#121a33] sm:text-[1.62rem] dark:text-slate-50">
        {founder.greeting} <span className="italic">{founder.given}</span> {founder.family}
      </h3>

      {/* ── Institutional affiliation (secondary) ───────────────────── */}
      <p className="mt-1.5 text-[11.5px] font-medium leading-snug tracking-[0.01em] text-slate-500 sm:text-xs dark:text-slate-400">
        {founder.institution}
      </p>
    </article>
  );
}

export function FoundersSection(): JSX.Element {
  return (
    <section
      aria-labelledby="founders-heading"
      className="mx-auto w-full max-w-6xl text-center"
    >
      {/* ── Eyebrow ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-center gap-2.5">
        <span aria-hidden="true" className="h-px w-5 bg-[#b08d4f]/55 dark:bg-[#e0c48f]/40" />
        <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.2em] text-[#0f766e] sm:text-[9.5px] dark:text-[#7dd3c8]">
          Founders &amp; Academic Leadership
        </span>
        <span aria-hidden="true" className="h-px w-5 bg-[#b08d4f]/55 dark:bg-[#e0c48f]/40" />
      </div>

      {/* ── Main heading ────────────────────────────────────────────── */}
      <h2
        id="founders-heading"
        className="mx-auto mt-3 max-w-xl font-display text-[1.45rem] font-semibold leading-[1.16] tracking-[-0.02em] text-[#121a33] sm:text-[1.8rem] lg:text-[2.05rem] dark:text-slate-50"
      >
        <span className="block">Built on Knowledge.</span>
        <span className="block font-serif text-[1.08em] font-normal italic tracking-[-0.005em] text-[#0f766e] dark:text-[#86d8cf]">
          Driven by Education.
        </span>
      </h2>

      {/* ── Supporting description ──────────────────────────────────── */}
      <p className="mx-auto mt-3 max-w-[34rem] text-[12.5px] leading-relaxed text-slate-500 sm:text-[13.5px] dark:text-slate-400">
        An independent faculty-led initiative dedicated to making structured, evidence-based
        medical education accessible to the next generation of medical professionals.
      </p>

      {/* ── Two equal founder profile cards ─────────────────────────── */}
      <div className="mx-auto mt-6 grid w-full max-w-[46rem] grid-cols-1 items-stretch gap-3.5 sm:mt-7 sm:gap-4 md:grid-cols-2">
        {FOUNDERS.map((founder) => (
          <FounderCard key={founder.id} founder={founder} />
        ))}
      </div>
    </section>
  );
}

export default FoundersSection;
