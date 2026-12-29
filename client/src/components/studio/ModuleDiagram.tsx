import { ArrowDown, ArrowRight, GitBranch, RefreshCw } from 'lucide-react';
import type { DiagramKind, ModuleDiagram as ModuleDiagramData } from '@/data/studio/moduleDiagrams';
import { DIAGRAM_KIND_LABELS } from '@/data/studio/moduleDiagrams';
import { cn } from '@/lib/utils';

/**
 * Schematic diagram renderer for Visual Concept Notes body sections.
 * Data-driven (moduleDiagrams.ts + per-module JSON chunks); no external
 * images and no anatomical illustration — clean labelled nodes whose text is
 * fully readable by screen readers via list semantics and the caption.
 * Palette matches the notes (navy #203B5E / teal #138F83) with brass accents
 * from the PG redesign; dark-mode aware; no animation required.
 */

const SEQUENTIAL: ReadonlySet<DiagramKind> = new Set(['causal-chain', 'cascade', 'timeline', 'algorithm']);

function NodeCard({
  label,
  detail,
  tone,
}: {
  label: string;
  detail?: string;
  tone: 'start' | 'decision' | 'end' | 'plain' | 'card';
}) {
  const tones: Record<typeof tone, string> = {
    start: 'border-[#203B5E] bg-[#203B5E] text-white',
    decision:
      'border-2 border-amber-400 bg-[#FFF8E7] text-[#3B2A05] dark:border-amber-400/60 dark:bg-amber-500/10 dark:text-amber-50',
    end: 'border-emerald-300 bg-[#ECF8F0] text-[#14532D] dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-emerald-50',
    plain:
      'border-[#138F83]/40 bg-[#EAF6F4] text-[#123B3A] dark:border-teal-400/35 dark:bg-teal-500/10 dark:text-teal-50',
    card: 'border-slate-900/[0.09] bg-white text-[#263445] dark:border-white/[0.12] dark:bg-slate-900 dark:text-slate-100',
  };
  return (
    <div className={cn('h-full rounded-xl border px-3.5 py-2.5 shadow-[0_1px_2px_rgba(32,59,94,0.05)]', tones[tone])}>
      <p className="break-words text-[13px] leading-snug font-bold">{label}</p>
      {detail ? (
        <p
          className={cn(
            'mt-1 break-words text-[12px] leading-relaxed',
            tone === 'start' ? 'text-white/85' : 'opacity-80',
          )}
        >
          {detail}
        </p>
      ) : null}
    </div>
  );
}

function SequentialDiagram({ diagram }: { diagram: ModuleDiagramData }) {
  const { nodes, edgeLabels, kind } = diagram;
  return (
    <ol className="mx-auto flex max-w-3xl list-none flex-col p-0">
      {nodes.map((node, i) => {
        const isDecision = kind === 'algorithm' && /\?\s*$/.test(node.label);
        const tone = isDecision ? 'decision' : i === 0 ? 'start' : i === nodes.length - 1 ? 'end' : 'plain';
        const edge = edgeLabels?.[i - 1]?.trim();
        return (
          <li key={i} className="relative">
            {i > 0 ? (
              <div className="flex flex-col items-center py-0.5" aria-hidden="true">
                <span className="h-2.5 w-px bg-slate-300 dark:bg-slate-600" />
                {edge ? (
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide',
                      /^yes$/i.test(edge) && 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
                      /^no$/i.test(edge) && 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
                      !/^yes$/i.test(edge) && !/^no$/i.test(edge) &&
                        'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                    )}
                  >
                    {edge}
                  </span>
                ) : null}
                <ArrowDown className="h-3.5 w-3.5 text-[#138F83] dark:text-teal-300" strokeWidth={2.5} />
              </div>
            ) : null}
            <NodeCard label={node.label} detail={node.detail} tone={tone} />
          </li>
        );
      })}
    </ol>
  );
}

function GridDiagram({ diagram }: { diagram: ModuleDiagramData }) {
  const { nodes, kind } = diagram;
  const cols = nodes.length <= 2 ? 'sm:grid-cols-2' : nodes.length === 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3';
  return (
    <ul className={cn('grid list-none gap-2.5 p-0', cols)}>
      {nodes.map((node, i) => (
        <li key={i} className="relative">
          <div className="h-full border-t-[3px] border-t-[#b08d4f] rounded-b-xl">
            <NodeCard label={node.label} detail={node.detail} tone="card" />
          </div>
          {kind === 'cycle' ? (
            <span
              aria-hidden="true"
              className="absolute -right-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-[#203B5E] p-1 text-white sm:block dark:bg-teal-600"
            >
              {i === nodes.length - 1 ? (
                <RefreshCw className="h-3 w-3" strokeWidth={2.5} />
              ) : (
                <ArrowRight className="h-3 w-3" strokeWidth={2.5} />
              )}
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const SCALE_TONES = [
  'border-emerald-300 bg-[#ECF8F0] text-[#14532D] dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-emerald-50',
  'border-teal-300 bg-[#EAF6F4] text-[#123B3A] dark:border-teal-400/40 dark:bg-teal-500/10 dark:text-teal-50',
  'border-amber-300 bg-[#FFF8E7] text-[#3B2A05] dark:border-amber-400/50 dark:bg-amber-500/10 dark:text-amber-50',
  'border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-400/40 dark:bg-orange-500/10 dark:text-orange-50',
  'border-rose-300 bg-[#FDF0F1] text-[#641220] dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-50',
  'border-rose-400 bg-rose-100 text-rose-950 dark:border-rose-400/60 dark:bg-rose-500/20 dark:text-rose-50',
  'border-[#203B5E] bg-[#203B5E] text-white',
];

function ThresholdScaleDiagram({ diagram }: { diagram: ModuleDiagramData }) {
  const { nodes } = diagram;
  return (
    <ol className="grid list-none gap-2 p-0 sm:grid-flow-col sm:auto-cols-fr">
      {nodes.map((node, i) => {
        const tone = SCALE_TONES[Math.min(i, SCALE_TONES.length - 1)];
        return (
          <li key={i} className={cn('rounded-xl border px-3 py-2.5', tone)}>
            <p className="break-words text-[12.5px] leading-snug font-bold">{node.label}</p>
            {node.detail ? <p className="mt-1 break-words text-[11.5px] leading-relaxed opacity-85">{node.detail}</p> : null}
          </li>
        );
      })}
    </ol>
  );
}

export function ModuleDiagram({ diagram }: { diagram: ModuleDiagramData }) {
  return (
    <figure
      data-module-diagram={diagram.kind}
      aria-label={`${diagram.title}. ${diagram.caption}`}
      className="my-4 overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-[#fbfaf7] shadow-sm dark:border-white/[0.1] dark:bg-slate-950/70"
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-[#b08d4f]/30 bg-white/70 px-4 py-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
        <GitBranch className="h-4 w-4 shrink-0 text-[#b08d4f]" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-[13.5px] font-bold text-[#203B5E] dark:text-slate-100">
          {diagram.title}
        </span>
        <span className="rounded-full bg-[#203B5E]/[0.07] px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-[#203B5E] uppercase dark:bg-white/10 dark:text-slate-200">
          {DIAGRAM_KIND_LABELS[diagram.kind]}
        </span>
      </div>
      <div className="px-3 py-4 sm:px-5">
        {SEQUENTIAL.has(diagram.kind) ? (
          <SequentialDiagram diagram={diagram} />
        ) : diagram.kind === 'threshold-scale' ? (
          <ThresholdScaleDiagram diagram={diagram} />
        ) : (
          <GridDiagram diagram={diagram} />
        )}
      </div>
      <figcaption className="border-t border-slate-900/[0.06] px-4 py-2.5 dark:border-white/[0.08]">
        <span className="block text-[12px] leading-relaxed text-slate-600 dark:text-slate-300">{diagram.caption}</span>
        <span className="mt-0.5 block text-[10.5px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
          {diagram.source}
        </span>
      </figcaption>
    </figure>
  );
}
