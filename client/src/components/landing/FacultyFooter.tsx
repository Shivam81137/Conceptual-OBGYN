import { useState, type CSSProperties } from 'react';
import { GraduationCap } from 'lucide-react';

/**
 * FacultyFooter
 * ---------------------------------------------------------------------------
 * An editorial dedication strip for the two faculty members behind the app:
 * a moonlit medallion portrait cut from its original background, wrapped in a
 * slowly orbiting conic ring over a tinted glass well. Light mode settles on
 * rose-and-brass alabaster; dark mode lifts the same palette with brighter
 * rose-gilt edges. Hover speeds the orbit, lifts the card and draws the name
 * rule; everything rests still under `prefers-reduced-motion`.
 *
 * Accent channels are passed to CSS as inline custom properties consumed by
 * `.faculty-*` rules in `index.css`.
 */

interface FacultyMember {
  id: string;
  greeting: string;
  given: string;
  family: string;
  initials: string;
  role: string;
  institution: string;
  photo: string;
  palette: {
    rgb: string;
    brightRgb: string;
    rgb2: string;
    brightRgb2: string;
  };
}

const FACULTY: readonly FacultyMember[] = [
  {
    id: 'bandana-sharma',
    greeting: 'Dr.',
    given: 'Bandana',
    family: 'Sharma',
    initials: 'BS',
    role: 'Professor',
    institution: 'GSVM Medical College, Kanpur',
    photo: '/doctors/dr-bandana-sharma.webp',
    palette: {
      rgb: '190 82 122',
      brightRgb: '250 170 198',
      rgb2: '212 132 94',
      brightRgb2: '252 198 164',
    },
  },
  {
    id: 'pavika-lal',
    greeting: 'Dr.',
    given: 'Pavika',
    family: 'Lal',
    initials: 'PL',
    role: 'Professor',
    institution: 'GSVM Medical College, Kanpur',
    photo: '/doctors/dr-pavika-lal.webp',
    palette: {
      rgb: '150 112 52',
      brightRgb: '232 200 140',
      rgb2: '112 94 170',
      brightRgb2: '186 172 246',
    },
  },
];

function paletteStyle(member: FacultyMember): CSSProperties {
  return {
    '--fac-rgb': member.palette.rgb,
    '--fac-bright-rgb': member.palette.brightRgb,
    '--fac-2-rgb': member.palette.rgb2,
    '--fac-2-bright-rgb': member.palette.brightRgb2,
  } as CSSProperties;
}

function FacultyCard({ member }: { member: FacultyMember }): JSX.Element {
  const [photoFailed, setPhotoFailed] = useState(false);
  const fullName = `${member.greeting} ${member.given} ${member.family}`;

  return (
    <article
      style={paletteStyle(member)}
      className="faculty-card group relative overflow-hidden rounded-[1.65rem] border border-white/75 bg-white/60 shadow-[0_22px_52px_-34px_rgba(15,23,42,0.4),0_4px_14px_-8px_rgba(15,23,42,0.1),inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-2xl dark:border-white/[0.08] dark:bg-white/[0.045] dark:shadow-[0_24px_56px_-30px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.06)]"
    >
      {/* Tinted aura — rose + brass in light, brightened in dark */}
      <div aria-hidden="true" className="faculty-aura pointer-events-none absolute inset-0" />

      {/* Top glass highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent opacity-90 dark:via-white/25"
      />

      {/* Hover light sweep across the card */}
      <span aria-hidden="true" className="faculty-sheen pointer-events-none absolute inset-0" />

      <div className="relative flex items-center gap-4 p-4 text-left lg:gap-5 lg:p-5">
        {/* ── Medallion portrait ──────────────────────────────────────── */}
        <div className="relative h-[5.35rem] w-[5.35rem] shrink-0 sm:h-[5.6rem] sm:w-[5.6rem] lg:h-[6.25rem] lg:w-[6.25rem]">
          <span
            aria-hidden="true"
            className="faculty-glow pointer-events-none absolute -inset-3 rounded-full blur-2xl"
          />

          {/* Slowly orbiting conic ring */}
          <span
            aria-hidden="true"
            className="faculty-ring pointer-events-none absolute -inset-[3px] rounded-full"
          />
          {/* Inner hairline gap between ring and tinted well */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-white shadow-[0_1px_0_rgba(255,255,255,0.9)] dark:bg-[#111827]"
          />

          <span className="faculty-well absolute inset-[3px] flex items-end justify-center overflow-hidden rounded-full">
            {/* Fallback monogram if the portrait cannot load */}
            <span
              aria-hidden="true"
              className="absolute inset-0 grid place-items-center font-serif text-2xl italic leading-none text-white/85 dark:text-white/40"
            >
              {member.initials}
            </span>
            {photoFailed ? null : (
              <img
                src={member.photo}
                alt={`Portrait of ${fullName}`}
                width={480}
                height={480}
                loading="lazy"
                decoding="async"
                onError={() => setPhotoFailed(true)}
                className="faculty-photo absolute inset-0 h-full w-full object-cover object-[center_22%]"
              />
            )}
            {/* Inner lens shading for depth */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_2px_6px_rgba(255,255,255,0.55),inset_0_-12px_18px_rgba(15,23,42,0.16)] dark:shadow-[inset_0_2px_6px_rgba(255,255,255,0.14),inset_0_-12px_18px_rgba(0,0,0,0.4)]"
            />
          </span>
        </div>

        {/* ── Name, role and institution ──────────────────────────────── */}
        <div className="min-w-0 flex-1 pr-6 lg:pr-10">
          <span className="faculty-role inline-flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.2em] sm:text-[9.5px]">
            <GraduationCap className="faculty-role-icon h-3 w-3 shrink-0" strokeWidth={2.2} aria-hidden="true" />
            {member.role}
          </span>

          <h3 className="mt-1 font-serif text-[1.4rem] leading-[1.12] tracking-[-0.01em] text-slate-900 lg:text-[1.7rem] dark:text-slate-50">
            <span className="block">
              {member.greeting} <span className="italic">{member.given}</span> {member.family}
            </span>
          </h3>

          <span
            aria-hidden="true"
            className="faculty-name-underline mt-1.5 block h-px w-8 rounded-full"
          />

          <p className="mt-1.5 text-[11.5px] font-medium leading-snug text-slate-500 sm:text-xs dark:text-slate-400">
            {member.institution}
          </p>
        </div>
      </div>

      {/* Oversized serif monogram watermark — quiet editorial signature */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2 right-4 select-none font-serif text-[3.6rem] italic leading-none tracking-tight text-slate-900/[0.055] dark:text-white/[0.07] sm:text-[4.1rem]"
      >
        {member.initials}
      </span>
    </article>
  );
}

export function FacultyFooter(): JSX.Element {
  return (
    <section aria-label="Faculty behind Conceptual OBGYN" className="mx-auto w-full max-w-6xl text-left">
      {/* Section rule — matches the landing-page chapters (01, 02, 03) */}
      <div className="mb-4 flex items-center gap-3 px-0.5">
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-slate-200/70 bg-white/60 px-1.5 font-mono text-[9px] font-semibold tracking-[0.12em] text-slate-500 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400">
          03
        </span>
        <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
          Guided by faculty
        </span>
        <span className="h-px flex-1 bg-gradient-to-r from-slate-300/80 via-slate-200/60 to-transparent dark:from-white/15 dark:via-white/[0.06]" />
        <span className="hidden font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-slate-400 sm:inline dark:text-slate-500">
          GSVM Medical College · Kanpur
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {FACULTY.map((member) => (
          <FacultyCard key={member.id} member={member} />
        ))}
      </div>
    </section>
  );
}

export default FacultyFooter;
