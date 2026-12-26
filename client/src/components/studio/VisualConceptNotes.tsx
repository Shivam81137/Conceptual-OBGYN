import { useEffect, useRef, useState } from 'react';
import { AlertCircle, BadgeCheck, Info, Loader2, ShieldAlert } from 'lucide-react';
import type { FinalBlock, FinalModule } from '@/lib/finalModule';
import { fetchFinalModule } from '@/lib/finalModule';
import { FlowchartDiagram } from '@/components/studio/FlowchartDiagram';
import { ClinicalDiagram } from '@/components/studio/ClinicalDiagram';
import type { StudioModule } from '@/data/studio/types';
import { cn } from '@/lib/utils';

const scrollToId = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

/** Semantic clinical table: navy (#203B5E) sticky header, soft alternating
 *  rows (#F5F8FC), teal accent, subtle horizontal rules only. */
export function ClinicalTable({ rows, title }: { rows: string[][]; title?: string }) {
  const [head, ...rest] = rows;
  return (
    <div className="mt-6 overflow-x-auto rounded-xl border border-[#E4EAF0] bg-white shadow-[0_1px_2px_rgba(32,59,94,0.05)]">
      {title ? (
        <p className="px-4 py-2 text-[12px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </p>
      ) : null}
      <table className="w-full border-collapse text-left text-[13px] leading-relaxed">
        {head ? (
          <thead>
            <tr>
              {head.map((c, i) => (
                <th key={i} scope="col" className="sticky top-0 border-b-2 border-[#138F83] bg-[#203B5E] px-4 py-3 font-semibold text-white uppercase tracking-[0.05em] text-[12px]">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        ) : null}
        <tbody>
          {rest.map((row, r) => (
            <tr key={r} className={r % 2 ? 'bg-[#F5F8FC]' : 'bg-white'}>
              {row.map((c, i) => (
                <td key={i} className="border-b border-[#E4EAF0] px-4 py-3 align-top text-[#263445] last:border-b-0">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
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
    <div className={`mt-4 rounded-xl border ${v.bg} ${v.border} p-4`}>
      <div className="flex gap-3">
        <div className={`shrink-0 ${v.icon}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          {title ? (
            <p className={`font-bold text-[13px] ${v.titleColor}`}>{title}</p>
          ) : null}
          <p className={`mt-1 text-[13.5px] leading-relaxed ${v.text}`}>{children}</p>
        </div>
      </div>
    </div>
  );
}

function BlockView({ block, diagramIndex }: { block: FinalBlock; diagramIndex: number }) {
  switch (block.type) {
    case 'heading':
      return (
        <h3 className="mt-6 mb-2 flex items-baseline gap-2 text-[15px] font-bold text-slate-900 dark:text-white border-b border-[#E4EAF0] pb-1.5 dark:border-white/[0.08]">
          {block.text}
        </h3>
      );
    case 'subheading':
      return (
        <h4 className="mt-4 mb-1.5 text-[14px] font-semibold text-slate-800 dark:text-slate-200">
          {block.text}
        </h4>
      );
    case 'paragraph':
      return (
        <p className="mt-3 mb-3 text-[14px] leading-relaxed text-[#263445] dark:text-slate-300">
          {block.text}
        </p>
      );
    case 'bullets':
      return (
        <ul className="mt-3 mb-4 space-y-2 list-disc pl-6">
          {block.items.map((item, i) => (
            <li key={i} className="text-[14px] leading-relaxed text-[#263445] dark:text-slate-300">
              {item}
            </li>
          ))}
        </ul>
      );
    case 'numbered':
      return (
        <ol className="mt-3 mb-4 space-y-2 list-decimal pl-6">
          {block.items.map((item, i) => (
            <li key={i} className="text-[14px] leading-relaxed text-[#263445] dark:text-slate-300">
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
        <pre className="mt-4 mb-4 overflow-x-auto rounded-xl border border-slate-900/[0.08] bg-slate-950/[0.03] p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:border-white/[0.1] dark:bg-black/30 dark:text-slate-300">
          {block.text}
        </pre>
      );
    case 'diagram':
      return (
        <div id={`fm-diagram-${diagramIndex}`} className="mt-6 mb-6 scroll-mt-36">
          <FlowchartDiagram label={block.label} ascii={block.ascii} graph={block.graph} defaultExpanded />
        </div>
      );
    default:
      return null;
  }
}

interface VisualConceptNotesProps {
  module: StudioModule;
  number: number | string;
}

/**
 * The single canonical Visual Concept Notes view: the finalized 11-point
 * clinical text (sections 01-11) rendered as one continuous professional
 * notes page, followed by the module's bespoke concept diagrams, pearls
 * and examiner traps migrated from the legacy bundled notes.
 */
export function VisualConceptNotes({ module, number }: VisualConceptNotesProps) {
  const moduleNum = Number.parseInt(String(number), 10);
  const [data, setData] = useState<FinalModule | null | undefined>(undefined);
  const roots = useRef(new Map<string, HTMLElement | null>());

  useEffect(() => {
    let alive = true;
    setData(undefined);
    void fetchFinalModule(moduleNum).then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, [moduleNum]);

  if (data === undefined) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-slate-900/[0.07] bg-white/80 p-5 text-sm text-slate-600 dark:border-white/[0.09] dark:bg-slate-950/70 dark:text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading the finalized 11-point clinical text…
      </div>
    );
  }
  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-900/[0.07] bg-white/80 p-5 text-sm text-slate-600 dark:border-white/[0.09] dark:bg-slate-950/70 dark:text-slate-300">
        No finalized 11-point text is available for this module yet. The Visual Concept Notes tab remains the
        curated interactive version.
      </div>
    );
  }

  let diagramCounter = -1;

  // Migrated unique assets from the legacy bundled concept notes: bespoke
  // SVG diagrams, golden-rule pearls and examiner traps (text content of the
  // legacy notes is superseded by the canonical 11-section text above).
  const atlasDiagrams = module.notes.flatMap((n) => [...(n.diagram ?? [])]);
  const pearls = [...new Set(module.notes.flatMap((n) => [...(n.pearls ?? [])]))];
  const trapMap = new Map<string, { title: string; body?: string }>();
  for (const n of module.notes) {
    for (const t of [...(n.trap ? [n.trap] : []), ...(n.traps ?? [])]) {
      if (!trapMap.has(t.title)) trapMap.set(t.title, t);
    }
  }
  const traps = [...trapMap.values()];

  return (
    <div className="space-y-4">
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
          <h2 className="mt-4 mb-3 flex items-baseline gap-2 text-[18px] font-bold text-slate-900 dark:text-white border-b border-[#203B5E] pb-2 dark:border-white/[0.12]">
            <span className={cn('text-teal-600 dark:text-teal-300')}>{sec.num}.</span> {sec.title}
          </h2>
          {sec.blocks.length === 0 ? (
            <p className="mt-2 text-[13px] text-slate-400">No content recorded under this heading in the finalized text.</p>
          ) : (
            sec.blocks.map((b, i) => {
              if (b.type === 'diagram') diagramCounter++;
              return <BlockView key={i} block={b} diagramIndex={diagramCounter} />;
            })
          )}
        </section>
      ))}

      {/* Migrated visual atlas: bespoke diagrams, pearls and traps */}
      {atlasDiagrams.length || pearls.length || traps.length ? (
        <section
          aria-label="Visual atlas and examiner pearls"
          className="rounded-2xl border border-slate-900/[0.07] bg-white/85 p-4 shadow-sm backdrop-blur dark:border-white/[0.09] dark:bg-slate-950/75 sm:p-5"
        >
          <h2 className="text-[17px] font-bold text-slate-900 dark:text-white">Visual atlas &amp; examiner pearls</h2>
          <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">
            Bespoke concept diagrams and high-yield rules migrated from the interactive concept vault for this module.
          </p>
          {atlasDiagrams.length ? (
            <div className="mt-4 space-y-4">
              {atlasDiagrams.map((d, i) => (
                <ClinicalDiagram key={`${d.kind}-${i}`} diagram={d} />
              ))}
            </div>
          ) : null}
          {pearls.length ? (
            <div className="mt-5">
              <h3 className="text-[13px] font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">Golden rules</h3>
              <ul className="mt-2 space-y-1.5">
                {pearls.map((p, i) => (
                  <li key={i} className="flex gap-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
                    <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    <span>{p}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {traps.length ? (
            <div className="mt-5">
              <h3 className="text-[13px] font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">Examiner traps</h3>
              <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
                {traps.map((t, i) => (
                  <div key={i} className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] p-3">
                    <p className="text-[13px] font-bold text-rose-700 dark:text-rose-300">{t.title}</p>
                    {t.body ? <p className="mt-1 text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-300">{t.body}</p> : null}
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
