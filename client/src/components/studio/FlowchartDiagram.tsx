import { useMemo, useState } from 'react';
import { FileText, GitBranch } from 'lucide-react';
import type { FinalFlowEdge, FinalFlowGraph, FinalFlowNode } from '@/lib/finalModule';
import { cn } from '@/lib/utils';

interface FlowchartDiagramProps {
  label?: string;
  ascii: string;
  graph: FinalFlowGraph;
  defaultExpanded?: boolean;
}

type NodeKind = 'start' | 'decision' | 'emergency' | 'diagnostic' | 'endpoint' | 'action';

const kindOf = (node: FinalFlowNode, isRoot: boolean, isEnd: boolean): NodeKind => {
  if (node.decision) return 'decision';
  if (isRoot) return 'start';
  if (/emergency|urgent|resuscitat|call for help|immediate|critical care/i.test(node.text)) return 'emergency';
  if (isEnd) return 'endpoint';
  if (/diagnos|investigat|screen|confirm|assess|examine|test|measure/i.test(node.text)) return 'diagnostic';
  return 'action';
};

const KIND_STYLES: Record<NodeKind, string> = {
  start: 'border-[#1e3a5f] bg-[#1e3a5f] text-white',
  decision: 'border-amber-500 bg-amber-50 text-slate-900 dark:bg-amber-500/10 dark:text-amber-50',
  emergency: 'border-rose-300 bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-100',
  diagnostic: 'border-teal-300 bg-teal-50 text-slate-900 dark:bg-teal-500/10 dark:text-teal-50',
  endpoint: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-100',
  action: 'border-slate-300 bg-white text-slate-800 dark:bg-slate-900 dark:text-slate-100',
};

const KIND_BADGE: Record<NodeKind, string> = {
  start: 'START',
  decision: 'DECISION',
  emergency: 'ESCALATE',
  diagnostic: 'ASSESS',
  endpoint: 'ENDPOINT',
  action: 'STEP',
};

/**
 * Clean vertical decision-tree flowchart.
 * The extracted graph is linearized depth-first: a single centered column,
 * branches indented under their decision with a thin rail — no overlaps,
 * no crossings, no clipped text at any viewport (native HTML wrapping).
 * Graphs flagged poor by the generator are demoted to a collapsed
 * source-text details view instead of rendering a messy chart.
 */
export function FlowchartDiagram({ label, ascii, graph }: FlowchartDiagramProps) {
  const [showAscii, setShowAscii] = useState(false);
  const usable = graph.nodes.length >= 3 && graph.edges.length >= 2 && graph.quality !== 'poor';

  const { roots, childrenOf, byId } = useMemo(() => {
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const childrenOf = new Map<string, FinalFlowEdge[]>();
    const indeg = new Map<string, number>(graph.nodes.map((n) => [n.id, 0]));
    for (const e of graph.edges) {
      if (!byId.has(e.from) || !byId.has(e.to)) continue;
      if (!childrenOf.has(e.from)) childrenOf.set(e.from, []);
      childrenOf.get(e.from)!.push(e);
      indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
    }
    const order = (a: FinalFlowNode, b: FinalFlowNode) => a.cx - b.cx;
    for (const list of childrenOf.values()) {
      list.sort((x, y) => order(byId.get(x.to)!, byId.get(y.to)!));
    }
    let roots = graph.nodes.filter((n) => (indeg.get(n.id) ?? 0) === 0).sort(order);
    if (!roots.length && graph.nodes.length) roots = [graph.nodes[0]];
    return { roots, childrenOf, byId };
  }, [graph]);

  const visited = new Set<string>();
  const renderNode = (node: FinalFlowNode, edgeLabel: string | undefined, depth: number): JSX.Element[] => {
    const out = [];
    const isRoot = depth === 0 && !edgeLabel;
    const kids = childrenOf.get(node.id) ?? [];
    const kind = kindOf(node, isRoot, kids.length === 0 && visited.has(node.id) === false);
    const already = visited.has(node.id);
    visited.add(node.id);
    const chip = edgeLabel?.trim();
    out.push(
      <div key={`${node.id}-wrap`} className={cn(depth > 0 && 'ml-5 border-l-2 border-slate-300 pl-4 dark:border-slate-600')}>
        {chip ? (
          <div className="mb-1.5 flex justify-center" aria-hidden="true">
            <span
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide',
                chip === 'YES' && 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
                chip === 'NO' && 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
                chip !== 'YES' && chip !== 'NO' && 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
              )}
            >
              {chip}
            </span>
          </div>
        ) : null}
        {chip ? <div className="mx-auto mb-1.5 h-4 w-px bg-slate-300 dark:bg-slate-600" aria-hidden="true" /> : null}
        <div
          className={cn(
            'mx-auto w-full max-w-xl border px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)]',
            kind === 'start' || kind === 'endpoint' ? 'rounded-full text-center' : 'rounded-xl',
            KIND_STYLES[kind],
            kind === 'decision' && 'border-2',
          )}
        >
          <span className="mb-1 block text-[9px] font-bold tracking-[0.14em] opacity-70">{KIND_BADGE[kind]}</span>
          <p className={cn('text-[13px] leading-snug', kind === 'decision' ? 'font-bold' : 'font-medium')}>{node.text}</p>
        </div>
        {kids.length && !already ? (
          <div className="mx-auto h-5 w-px bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
        ) : null}
        {kids.length && !already
          ? kids.map((e) => {
              const child = byId.get(e.to)!;
              return renderNode(child, e.label, depth + 1);
            })
          : null}
        {kids.length ? <div className="h-2" /> : null}
      </div>,
    );
    return out.flat();
  };

  return (
    <figure className="overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-white/85 shadow-sm dark:border-white/[0.1] dark:bg-slate-950/70">
      <figcaption className="flex flex-wrap items-center gap-2 border-b border-slate-900/[0.06] px-4 py-3 dark:border-white/[0.08]">
        <GitBranch className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-300" aria-hidden="true" />
        <span className="min-w-0 basis-full text-[13px] font-semibold text-slate-800 sm:basis-auto sm:flex-1 dark:text-slate-100">
          {label || 'Clinical pathway'}
        </span>
        <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
          {usable ? `${graph.nodes.length} steps` : 'Source pathway'}
        </span>
        <button
          type="button"
          aria-pressed={showAscii}
          onClick={() => setShowAscii((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold',
            showAscii
              ? 'border-teal-600/40 bg-teal-500/15 text-teal-700 dark:text-teal-200'
              : 'border-slate-900/10 text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10',
          )}
        >
          <FileText className="h-3.5 w-3.5" /> Source text
        </button>
      </figcaption>

      {!usable ? (
        <details className="group">
          <summary className="cursor-pointer px-4 py-3 text-[11.5px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">
            Pathway preserved from the module text — open to view the original.
          </summary>
          <pre className="max-h-[520px] overflow-auto border-t border-slate-900/[0.06] bg-slate-950/[0.03] p-3 font-mono text-[10.5px] leading-relaxed text-slate-700 dark:border-white/[0.08] dark:bg-black/30 dark:text-slate-200">
            {ascii}
          </pre>
        </details>
      ) : showAscii ? (
        <pre className="max-h-[520px] overflow-auto bg-slate-950/[0.03] p-4 font-mono text-[10.5px] leading-relaxed text-slate-700 dark:bg-black/30 dark:text-slate-200">
          {ascii}
        </pre>
      ) : (
        <div className="px-4 py-5 sm:px-6">
          {roots.map((r) => renderNode(r, undefined, 0))}
          <p className="mx-auto mt-2 flex max-w-xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500">
            <span><span className="mr-1 inline-block h-2 w-3 rounded-full bg-[#1e3a5f]" />Start</span>
            <span><span className="mr-1 inline-block h-2 w-2 rotate-45 bg-amber-300 ring-1 ring-amber-600" />Decision</span>
            <span><span className="mr-1 inline-block h-2 w-3 rounded bg-teal-100 ring-1 ring-teal-600" />Assess</span>
            <span><span className="mr-1 inline-block h-2 w-3 rounded bg-rose-100 ring-1 ring-rose-600" />Escalate</span>
            <span><span className="mr-1 inline-block h-2 w-3 rounded-full bg-emerald-100 ring-1 ring-emerald-600" />Endpoint</span>
          </p>
        </div>
      )}
    </figure>
  );
}

/** Professional clinical flowchart (design-system alias). */
export const ClinicalFlowchart = FlowchartDiagram;
