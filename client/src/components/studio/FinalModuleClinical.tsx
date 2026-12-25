import { useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, BookOpenText, Hash, Loader2, Network, Route } from 'lucide-react';
import type { FinalBlock, FinalModule } from '@/lib/finalModule';
import { fetchFinalModule } from '@/lib/finalModule';
import { FlowchartDiagram } from '@/components/studio/FlowchartDiagram';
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
        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-900/[0.08] dark:border-white/[0.1]">
          <table className="w-full border-collapse text-left text-[12.5px]">
            {head ? (
              <thead>
                <tr className="bg-slate-900/[0.05] dark:bg-white/[0.07]">
                  {head.map((c, i) => (
                    <th key={i} className="border-b border-slate-900/[0.08] px-3 py-2 font-semibold text-slate-800 dark:border-white/[0.1] dark:text-slate-100">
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
          <FlowchartDiagram label={block.label} ascii={block.ascii} graph={block.graph} />
        </div>
      );
    default:
      return null;
  }
}

const KEY_NUMBER_RE = /\b\d+(?:\.\d+)?\s*(?:mg|mcg|g\b|mm|cm|mL|ml|%|weeks?|days?|hours?|IU|mmol\/L|g\/dL|x\s?10)/i;

function keyNumbers(data: FinalModule): string[] {
  const out: string[] = [];
  for (const sec of data.sections) {
    if (sec.num === '11') continue;
    for (const b of sec.blocks) {
      const texts =
        b.type === 'paragraph' ? [b.text] : b.type === 'bullets' ? b.items : [];
      for (const t of texts) {
        if (KEY_NUMBER_RE.test(t) && t.length >= 24 && t.length <= 240 && out.length < 8) out.push(t);
      }
    }
    if (out.length >= 8) break;
  }
  return out;
}

interface FinalModuleClinicalProps {
  module: StudioModule;
  number: number | string;
}

export function FinalModuleClinical({ module, number }: FinalModuleClinicalProps) {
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

  const numbers = useMemo(() => (data ? keyNumbers(data) : []), [data]);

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
  const chartLabels = data.flowcharts.map((f, i) => ({ ...f, anchor: i }));

  return (
    <div className="space-y-4">
      {/* Header */}
      <header className="rounded-2xl border border-slate-900/[0.07] bg-white/85 p-4 shadow-sm backdrop-blur dark:border-white/[0.09] dark:bg-slate-950/75 sm:p-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-3 py-1 text-[11px] font-bold tracking-wide text-white">
            <Hash className="h-3 w-3" aria-hidden="true" /> Module {data.num}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> {data.status}
          </span>
          <span className="rounded-full bg-slate-900/[0.06] px-3 py-1 text-[11px] font-medium text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
            Verified {data.verifiedDate}
          </span>
        </div>
        <h2 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">{data.title || module.title}</h2>
        {data.sourceTag ? (
          <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">Source: {data.sourceTag}</p>
        ) : null}
        <p className="mt-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
          Finalized clinical text in the fixed 11-point sequence — {data.sections.length} sections ·{' '}
          {data.flowcharts.length} flowcharts · source file <span className="font-mono text-[12px]">{data.sourceFile}</span>
        </p>
      </header>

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

      {/* Flowchart atlas */}
      {chartLabels.length ? (
        <section aria-label="Flowchart atlas" className="rounded-2xl border border-slate-900/[0.07] bg-white/85 p-4 backdrop-blur dark:border-white/[0.09] dark:bg-slate-950/75">
          <h3 className="flex items-center gap-2 text-[13px] font-bold text-slate-900 dark:text-white">
            <Route className="h-4 w-4 text-teal-600 dark:text-teal-300" aria-hidden="true" /> Flowchart atlas — tap to jump to a visual pathway
          </h3>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {chartLabels.map((f) => (
              <button
                key={f.anchor}
                type="button"
                onClick={() => scrollToId(`fm-diagram-${f.anchor}`)}
                className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-teal-600/25 bg-teal-500/[0.08] px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-500/20 dark:text-teal-200"
              >
                <Network className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{f.label}</span>
                <span className="shrink-0 text-teal-600/70 dark:text-teal-300/70">§{f.section}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            Yellow diamonds are clinical decisions; green/red chips mark YES/NO branches. Use “Original” on any
            chart to see the source pathway text.
          </p>
        </section>
      ) : null}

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

      {/* Revision strip */}
      {numbers.length ? (
        <section aria-label="Key numbers for revision" className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] p-4 dark:border-amber-400/20">
          <h3 className="flex items-center gap-2 text-[13px] font-bold text-slate-900 dark:text-white">
            <BookOpenText className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" /> Key numbers — rapid revision
          </h3>
          <ul className="mt-2 space-y-1.5">
            {numbers.map((t, i) => (
              <li key={i} className="text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                {t}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Lines containing doses/thresholds, extracted from the sections above. See the Flashcards &amp; MCQs tab
            for active recall.
          </p>
        </section>
      ) : null}
    </div>
  );
}
