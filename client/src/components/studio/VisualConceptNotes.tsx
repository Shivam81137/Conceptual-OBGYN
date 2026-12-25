import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Loader2 } from 'lucide-react';
import type { FinalBlock, FinalModule } from '@/lib/finalModule';
import { fetchFinalModule } from '@/lib/finalModule';
import { FlowchartDiagram } from '@/components/studio/FlowchartDiagram';
import { ClinicalDiagram } from '@/components/studio/ClinicalDiagram';
import type { StudioModule } from '@/data/studio/types';
import { cn } from '@/lib/utils';

const scrollToId = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

function BlockView({ block, diagramIndex }: { block: FinalBlock; diagramIndex: number }) {
  switch (block.type) {
    case 'heading':
      return <h3 className="mt-5 text-[15px] font-bold text-slate-900 dark:text-white">{block.text}</h3>;
    case 'paragraph':
      return <p className="mt-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">{block.text}</p>;
    case 'bullets':
      return (
        <ul className="mt-2 space-y-1.5">
          {block.items.map((item, i) => (
            <li key={i} className="flex gap-2 text-[13.5px] leading-relaxed text-slate-700 dark:text-slate-300">
              <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-teal-500" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      );
    case 'table': {
      const [head, ...rest] = block.rows;
      return (
        <div className="mt-3 max-h-[480px] overflow-auto rounded-xl border border-slate-900/[0.08] dark:border-white/[0.1]">
          <table className="w-full border-collapse text-left text-[12.5px]">
            {head ? (
              <thead>
                <tr className="bg-slate-900/[0.05] dark:bg-white/[0.07]">
                  {head.map((c, i) => (
                    <th key={i} scope="col" className="sticky top-0 border-b border-slate-900/[0.08] bg-slate-100 px-3 py-2 font-semibold text-slate-800 dark:border-white/[0.1] dark:bg-slate-900 dark:text-slate-100">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody>
              {rest.map((row, r) => (
                <tr key={r} className={r % 2 ? 'bg-slate-900/[0.02] dark:bg-white/[0.03]' : undefined}>
                  {row.map((c, i) => (
                    <td key={i} className="border-b border-slate-900/[0.05] px-3 py-2 align-top text-slate-700 dark:border-white/[0.06] dark:text-slate-300">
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
    case 'pre':
      return (
        <pre className="mt-3 overflow-x-auto rounded-xl border border-slate-900/[0.08] bg-slate-950/[0.03] p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:border-white/[0.1] dark:bg-black/30 dark:text-slate-300">
          {block.text}
        </pre>
      );
    case 'diagram':
      return (
        <div id={`fm-diagram-${diagramIndex}`} className="mt-3 scroll-mt-36">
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
      {/* Slim status line (module header above already carries title/source) */}
      <div className="flex flex-wrap items-center gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> {data.status}
        </span>
        <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
          Verified {data.verifiedDate} · {data.flowcharts.length} flowcharts
        </span>
      </div>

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
          <h2 className="flex items-baseline gap-2 text-[17px] font-bold text-slate-900 dark:text-white">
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
