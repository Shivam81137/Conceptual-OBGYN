import { useEffect, useRef, useState } from 'react';
import { AlertCircle, BadgeCheck, Info, Loader2, ShieldAlert } from 'lucide-react';
import type { FinalBlock, FinalModule } from '@/lib/finalModule';
import { fetchFinalModule } from '@/lib/finalModule';
import type { StudioModule } from '@/data/studio/types';
import { MODULE_FLOWCHARTS } from '@/data/studio/moduleFlowcharts';
import { ModuleFlowchart } from '@/components/studio/ModuleFlowchart';
import type { ModuleDiagram as ModuleDiagramData } from '@/data/studio/moduleDiagrams';
import { fetchModuleDiagrams } from '@/data/studio/moduleDiagrams';
import { ModuleDiagram } from '@/components/studio/ModuleDiagram';
import { cn } from '@/lib/utils';

const scrollToId = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

/** Semantic clinical table: navy (#203B5E) sticky header, soft alternating
 *  rows (#F5F8FC), teal accent, subtle horizontal rules only. */
export function ClinicalTable({ rows, title }: { rows: string[][]; title?: string }) {
  const [head, ...rest] = rows;
  const cols = head?.length ?? 0;
  // Wide tables keep a readable minimum width and scroll inside their own
  // container instead of squeezing columns into unreadable thin strips.
  const minWidthClass =
    cols >= 5 ? 'min-w-[820px]' : cols === 4 ? 'min-w-[720px]' : cols === 3 ? 'min-w-[580px]' : 'w-full';
  return (
    <div className="my-3">
      <div
        data-clinical-table
        tabIndex={0}
        role="region"
        aria-label={title || 'Clinical table (scroll horizontally if needed)'}
        className="overflow-x-auto overscroll-x-contain rounded-xl border border-[#E4EAF0] bg-white shadow-[0_1px_2px_rgba(32,59,94,0.05)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#138F83]/50 dark:border-white/[0.1] dark:bg-slate-950/60"
      >
        {title ? (
          <p className="px-3 py-2 text-[12px] font-semibold uppercase tracking-wider text-slate-500 sm:px-4 dark:text-slate-400">
            {title}
          </p>
        ) : null}
        <table className={cn('w-full border-collapse text-left text-[12.5px] leading-relaxed sm:text-[13px]', minWidthClass)}>
          {head ? (
            <thead>
              <tr>
                {head.map((c, i) => (
                  <th
                    key={i}
                    scope="col"
                    className="border-b-2 border-[#138F83] bg-[#203B5E] px-3 py-2.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-white sm:px-4 sm:py-3 sm:text-[12px]"
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {rest.map((row, r) => (
              <tr key={r} className={r % 2 ? 'bg-[#F5F8FC] dark:bg-white/[0.03]' : 'bg-white dark:bg-transparent'}>
                {row.map((c, i) => (
                  <td
                    key={i}
                    className="break-words border-b border-[#E4EAF0] px-3 py-2.5 align-top text-[#263445] last:border-b-0 sm:px-4 sm:py-3 dark:border-white/[0.08] dark:text-slate-200"
                  >
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cols >= 4 ? (
        <p className="mt-1 text-[11px] text-slate-400 lg:hidden dark:text-slate-500">
          Swipe the table sideways to see all columns.
        </p>
      ) : null}
    </div>
  );
}

/** Clinical alert box — used for red flags, cautions, high-yield facts. */
function ClinicalAlert({ kind, title, children }: { kind: 'info' | 'caution' | 'red-flag' | 'high-yield'; title?: string; children: React.ReactNode }) {
  const variants: Record<string, { bg: string; border: string; icon: string; text: string; titleColor: string }> = {
    info: { bg: 'bg-[#EAF2FC]/60', border: 'border-[#203B5E]/20', icon: 'text-[#203B5E]', text: 'text-[#203B5E]', titleColor: 'text-[#203B5E]' },
    caution: { bg: 'bg-[#FFF4D8]/60', border: 'border-[#B45309]/20', icon: 'text-[#B45309]', text: 'text-[#92400E]', titleColor: 'text-[#B45309]' },
    'red-flag': { bg: 'bg-[#FCEBEC]/60', border: 'border-[#BE123C]/20', icon: 'text-[#BE123C]', text: 'text-[#991B1B]', titleColor: 'text-[#BE123C]' },
    'high-yield': { bg: 'bg-[#E8F5EC]/60', border: 'border-[#15803d]/20', icon: 'text-[#15803d]', text: 'text-[#14532d]', titleColor: 'text-[#15803d]' },
  };
  const v = variants[kind];
  const Icon = kind === 'red-flag' ? AlertCircle : kind === 'caution' ? ShieldAlert : kind === 'high-yield' ? BadgeCheck : Info;
  return (
    <div className={`my-3 rounded-xl border ${v.bg} ${v.border} p-3.5`}>
      <div className="flex gap-2.5">
        <div className={`shrink-0 ${v.icon}`}>
          <Icon className="mt-0.5 h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          {title ? (
            <p className={`font-bold text-[13px] ${v.titleColor}`}>{title}</p>
          ) : null}
          <p className={`${title ? 'mt-0.5' : ''} break-words text-[13.5px] leading-[1.6] ${v.text}`}>{children}</p>
        </div>
      </div>
    </div>
  );
}

function BlockView({ block }: { block: FinalBlock }) {
  switch (block.type) {
    case 'heading':
      return (
        <h3 className="mt-4 mb-1.5 flex items-baseline gap-2 break-words border-b border-[#E4EAF0] pb-1 text-[15px] font-bold text-slate-900 dark:border-white/[0.08] dark:text-white">
          {block.text}
        </h3>
      );
    case 'subheading':
      return (
        <h4 className="mt-3 mb-1 break-words text-[14px] font-semibold text-slate-800 dark:text-slate-200">
          {block.text}
        </h4>
      );
    case 'paragraph':
      return (
        <p className="my-2 break-words text-[14px] leading-[1.6] text-[#263445] dark:text-slate-300">
          {block.text}
        </p>
      );
    case 'bullets':
      return (
        <ul className="my-2 list-disc space-y-1.5 pl-5">
          {block.items.map((item, i) => (
            <li key={i} className="break-words text-[14px] leading-[1.6] text-[#263445] dark:text-slate-300">
              {item}
            </li>
          ))}
        </ul>
      );
    case 'numbered':
      return (
        <ol className="my-2 list-decimal space-y-1.5 pl-5">
          {block.items.map((item, i) => (
            <li key={i} className="break-words text-[14px] leading-[1.6] text-[#263445] dark:text-slate-300">
              {item}
            </li>
          ))}
        </ol>
      );
    case 'table':
      return <ClinicalTable rows={block.rows} />;
    case 'alert':
      return <ClinicalAlert kind={block.kind ?? 'info'} title={block.title} children={block.text} />;
    case 'pre':
      return (
        <pre className="my-3 overflow-x-auto rounded-xl border border-slate-900/[0.08] bg-slate-950/[0.03] p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:border-white/[0.1] dark:bg-black/30 dark:text-slate-300">
          {block.text}
        </pre>
      );
    default:
      return null;
  }
}

export interface NotesFocusTarget {
  /** "01"–"11" for a finalized section, or "pearls" for golden rules/traps. */
  num: string;
  /** Changes on every search jump so re-selecting the same section still scrolls. */
  nonce: number;
}

interface VisualConceptNotesProps {
  module: StudioModule;
  number: number | string;
  focusSection?: NotesFocusTarget | null;
}

/**
 * The single canonical Visual Concept Notes view: the finalized clinical
 * text rendered as one continuous professional notes page with 11 sections.
 * Section 11 renders curated, clean top-down management flowcharts (no raw
 * ASCII), followed by the module's pearls and examiner traps.
 */
export function VisualConceptNotes({ module, number, focusSection }: VisualConceptNotesProps) {
  const moduleNum = Number.parseInt(String(number), 10);
  const [data, setData] = useState<FinalModule | null | undefined>(undefined);
  const [diagrams, setDiagrams] = useState<ModuleDiagramData[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const roots = useRef(new Map<string, HTMLElement | null>());

  useEffect(() => {
    let alive = true;
    setData(undefined);
    void fetchFinalModule(moduleNum).then((d) => {
      if (alive) setData(d);
    });
    void fetchModuleDiagrams(moduleNum).then((d) => {
      if (alive) setDiagrams(d);
    });
    return () => {
      alive = false;
    };
  }, [moduleNum, reloadKey]);

  /* Deep links from the ⌘K search: wait for the notes DOM, then scroll to the
     matched section (or the golden-rules/traps block). */
  useEffect(() => {
    if (!data || !focusSection) return undefined;
    const targetId = focusSection.num === 'pearls' ? 'fm-pearls' : `fm-s${focusSection.num}`;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(targetId);
      if (!target) return;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [data, focusSection]);

  if (data === undefined) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-slate-900/[0.07] bg-white/80 p-5 text-sm text-slate-600 dark:border-white/[0.09] dark:bg-slate-950/70 dark:text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading module notes…
      </div>
    );
  }
  if (!data) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-900/[0.07] bg-white/80 p-5 text-sm text-slate-600 dark:border-white/[0.09] dark:bg-slate-950/70 dark:text-slate-300"
      >
        <p>Module notes could not be loaded. Check your connection and try again.</p>
        <button
          type="button"
          onClick={() => setReloadKey((n) => n + 1)}
          className="rounded-full border border-slate-900/[0.12] bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-900/20 hover:text-slate-900 dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.1]"
        >
          Retry
        </button>
      </div>
    );
  }

  // Migrated unique assets from the legacy bundled concept notes: golden-rule
  // pearls and examiner traps (text content of the legacy notes is superseded
  // by the canonical finalized text above; legacy SVG diagrams are no longer
  // rendered in the student-facing notes).
  const flowcharts = MODULE_FLOWCHARTS[String(moduleNum).padStart(2, '0')] ?? [];
  const diagramsBySection = new Map<string, ModuleDiagramData[]>();
  for (const d of diagrams) {
    const list = diagramsBySection.get(d.section) ?? [];
    list.push(d);
    diagramsBySection.set(d.section, list);
  }

  const pearls = [...new Set(module.notes.flatMap((n) => [...(n.pearls ?? [])]))];
  const trapMap = new Map<string, { title: string; body?: string }>();
  for (const n of module.notes) {
    for (const t of [...(n.trap ? [n.trap] : []), ...(n.traps ?? [])]) {
      if (!trapMap.has(t.title)) trapMap.set(t.title, t);
    }
  }
  const traps = [...trapMap.values()];

  return (
    <div className="space-y-3">
      {/* Section navigation */}
      <nav aria-label="Module sections" className="sticky top-2 z-20 -mx-1 overflow-x-auto px-1 pb-1">
        <div className="flex w-max gap-1.5 rounded-2xl border border-slate-900/[0.07] bg-white/90 p-1.5 shadow-sm backdrop-blur dark:border-white/[0.09] dark:bg-slate-950/85">
          {data.sections.map((s) => (
            <button
              key={s.num}
              type="button"
              onClick={() => scrollToId(`fm-s${s.num}`)}
              className="whitespace-nowrap rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-teal-500/15 hover:text-teal-800 dark:text-slate-300 dark:hover:text-teal-200"
            >
              {s.num}. {s.title}
            </button>
          ))}
        </div>
      </nav>

      {/* Sections */}
      {data.sections.map((sec) => (
        <section
          key={sec.num}
          id={`fm-s${sec.num}`}
          ref={(el) => {
            roots.current.set(sec.num, el);
          }}
          className="scroll-mt-32 rounded-2xl border border-slate-900/[0.07] bg-white/85 p-4 shadow-sm backdrop-blur dark:border-white/[0.09] dark:bg-slate-950/75 sm:p-5"
          aria-label={sec.heading}
        >
          <h2 className="mt-1 mb-2.5 flex items-baseline gap-2 border-b border-[#203B5E] pb-1.5 text-[18px] font-bold text-slate-900 dark:border-white/[0.12] dark:text-white">
            <span className={cn('text-teal-600 dark:text-teal-300')}>{sec.num}.</span> {sec.title}
          </h2>
          {sec.num === '11' ? (
            <>
              {flowcharts.length ? (
                <div className="mt-3 space-y-4">
                  {flowcharts.map((chart, i) => (
                    <ModuleFlowchart key={chart.title} chart={chart} index={i} total={flowcharts.length} />
                  ))}
                </div>
              ) : (
                <p className="mt-1.5 text-[13.5px] text-slate-500 dark:text-slate-400">
                  Not established in the reviewed sources.
                </p>
              )}
            </>
          ) : null}
          {sec.blocks.length === 0 && !(sec.num === '11' && flowcharts.length) ? (
            <p className="mt-1.5 text-[13.5px] text-slate-500 dark:text-slate-400">
              Not established in the reviewed sources.
            </p>
          ) : (
            <>
              {sec.blocks.slice(0, 1).map((b, i) => (
                <BlockView key={i} block={b} />
              ))}
              {(diagramsBySection.get(sec.num) ?? []).map((d) => (
                <ModuleDiagram key={d.title} diagram={d} />
              ))}
              {sec.blocks.slice(1).map((b, i) => (
                <BlockView key={i + 1} block={b} />
              ))}
            </>
          )}
        </section>
      ))}

      {/* Migrated pearls and examiner traps */}
      {pearls.length || traps.length ? (
        <section
          id="fm-pearls"
          aria-label="Golden rules and examiner pearls"
          className="scroll-mt-32 rounded-2xl border border-slate-900/[0.07] bg-white/85 p-4 shadow-sm backdrop-blur dark:border-white/[0.09] dark:bg-slate-950/75 sm:p-5"
        >
          <h2 className="text-[17px] font-bold text-slate-900 dark:text-white">Golden rules &amp; examiner pearls</h2>
          <p className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
            High-yield rules and examiner traps migrated from the interactive concept vault for this module.
          </p>
          {pearls.length ? (
            <div className="mt-4">
              <h3 className="text-[13px] font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">Golden rules</h3>
              <ul className="mt-1.5 space-y-1">
                {pearls.map((p, i) => (
                  <li key={i} className="flex gap-2 text-[13.5px] leading-[1.6] text-slate-700 dark:text-slate-300">
                    <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {traps.length ? (
            <div className="mt-4">
              <h3 className="text-[13px] font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">Examiner traps</h3>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                {traps.map((t, i) => (
                  <div key={i} className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3">
                    <p className="text-[13px] font-bold text-rose-700 dark:text-rose-300">{t.title}</p>
                    {t.body ? <p className="mt-0.5 text-[12.5px] leading-[1.6] text-slate-700 dark:text-slate-300">{t.body}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
