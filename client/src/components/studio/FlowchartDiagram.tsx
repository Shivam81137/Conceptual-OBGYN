import { useMemo, useState } from 'react';
import { FileText, GitBranch } from 'lucide-react';
import type { FinalFlowGraph, FinalFlowNode } from '@/lib/finalModule';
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
  // Every leaf of the algorithm is an endpoint, even if its wording mentions
  // a test or escalation; urgency colouring still applies to mid-path steps.
  if (isEnd) return 'endpoint';
  if (/emergency|urgent|resuscitat|call for help|immediate|critical care|escalat|caesarean hysterectomy/i.test(node.text)) {
    return 'emergency';
  }
  if (/diagnos|investigat|screen|confirm|assess|examine|test|measure|classif|stage|grad/i.test(node.text)) {
    return 'diagnostic';
  }
  return 'action';
};

const KIND_STYLES: Record<NodeKind, string> = {
  start: 'border-[#203B5E] bg-[#203B5E] text-white',
  decision: 'border-amber-500 bg-amber-50 text-slate-900 dark:border-amber-400/70 dark:bg-amber-500/10 dark:text-amber-50',
  emergency: 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-100',
  diagnostic: 'border-teal-300 bg-teal-50 text-slate-900 dark:border-teal-400/40 dark:bg-teal-500/10 dark:text-teal-50',
  endpoint: 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-emerald-100',
  action: 'border-slate-300 bg-white text-slate-800 dark:border-white/15 dark:bg-slate-900 dark:text-slate-100',
};

const KIND_BADGE: Record<NodeKind, string> = {
  start: 'START',
  decision: 'DECISION',
  emergency: 'ESCALATE',
  diagnostic: 'ASSESS',
  endpoint: 'ENDPOINT',
  action: 'STEP',
};

interface RenderRow {
  node: FinalFlowNode;
  edgeLabel?: string;
  depth: number;
  isRoot: boolean;
  isEnd: boolean;
  /** Set on the first node of an alternative branch so the UI can show where
   *  that branch forked from. */
  forkFrom?: string;
}

/**
 * Clean top-down clinical algorithm.
 * Extracted nodes are linearized depth-first into a single centered column.
 * Branches are indented (capped on narrow viewports) with a rail, YES/NO chips
 * and a diamond marker for decisions — no overlapping boxes, crossing edges or
 * clipped text. Graphs flagged poor by the generator are demoted to a collapsed
 * source-text details view instead of rendering a messy chart.
 */
export function FlowchartDiagram({ label, ascii, graph }: FlowchartDiagramProps) {
  const [showAscii, setShowAscii] = useState(false);
  const usable = graph.nodes.length >= 3 && graph.edges.length >= 2 && graph.quality !== 'poor';

  const rows = useMemo<RenderRow[]>(() => {
    if (!usable) return [];
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const childrenOf = new Map<string, { to: string; label?: string }[]>();
    const indeg = new Map<string, number>(graph.nodes.map((n) => [n.id, 0]));
    for (const e of graph.edges) {
      if (!byId.has(e.from) || !byId.has(e.to)) continue;
      if (!childrenOf.has(e.from)) childrenOf.set(e.from, []);
      childrenOf.get(e.from)!.push({ to: e.to, label: e.label });
      indeg.set(e.to, (indeg.get(e.to) ?? 0) + 1);
    }
    // Branches keep source left-to-right ordering.
    for (const list of childrenOf.values()) {
      list.sort((a, b) => (byId.get(a.to)!.cx ?? 0) - (byId.get(b.to)!.cx ?? 0));
    }
    let roots = graph.nodes.filter((n) => (indeg.get(n.id) ?? 0) === 0);
    roots.sort(
      (a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || (a.cx ?? 0) - (b.cx ?? 0),
    );
    if (!roots.length && graph.nodes.length) roots = [graph.nodes[0]];

    const out: RenderRow[] = [];
    const visited = new Set<string>();
    const walk = (
      node: FinalFlowNode,
      edgeLabel: string | undefined,
      depth: number,
      forkFrom?: string,
    ) => {
      if (visited.has(node.id)) return;
      visited.add(node.id);
      const kids = (childrenOf.get(node.id) ?? []).filter((k) => !visited.has(k.to));
      out.push({
        node,
        edgeLabel,
        depth,
        isRoot: depth === 0 && !edgeLabel,
        isEnd: kids.length === 0,
        forkFrom,
      });
      kids.forEach((k, index) => {
        const child = byId.get(k.to);
        if (!child) return;
        // Later siblings start a separate branch; name the parent decision so
        // the reader never mistakes one branch's endpoint for the next step.
        walk(child, k.label, Math.min(depth + 1, 3), index > 0 ? node.text : undefined);
      });
    };
    for (const r of roots) walk(r, undefined, 0);
    // Any nodes not reached from a root (cycle-only components) are kept in
    // source reading order rather than silently dropped.
    for (const n of [...graph.nodes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
      if (!visited.has(n.id)) walk(n, undefined, 0);
    }
    return out;
  }, [graph, usable]);

  return (
    <figure className="overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-white/85 shadow-sm dark:border-white/[0.1] dark:bg-slate-950/70">
      <figcaption className="flex flex-wrap items-center gap-2 border-b border-slate-900/[0.06] px-3 py-2.5 dark:border-white/[0.08] sm:px-4 sm:py-3">
        <GitBranch className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-300" aria-hidden="true" />
        <span className="min-w-0 basis-full text-[13px] font-semibold text-slate-800 sm:basis-auto sm:flex-1 dark:text-slate-100">
          {label || 'Clinical pathway'}
        </span>
        <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300">
          {usable ? `${rows.length} steps` : 'Source pathway'}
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
          <FileText className="h-3.5 w-3.5" /> {showAscii ? 'View chart' : 'Source text'}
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
        <pre className="max-h-[520px] overflow-auto bg-slate-950/[0.03] p-3 font-mono text-[10.5px] leading-relaxed text-slate-700 dark:bg-black/30 dark:text-slate-200 sm:p-4">
          {ascii}
        </pre>
      ) : (
        <div className="px-3 py-4 sm:px-6 sm:py-5">
          <div className="mx-auto flex max-w-2xl flex-col">
            {rows.map((row, index) => {
              const { node, edgeLabel, depth, isRoot, isEnd } = row;
              const kind = kindOf(node, isRoot, isEnd);
              const chip = edgeLabel?.trim();
              // Cap indentation so deep pathways stay readable on mobile.
              const indent = Math.min(depth, 3) * 16;
              return (
                <div
                  key={`${node.id}-${index}`}
                  className="relative"
                  style={{ marginLeft: indent }}
                >
                  {depth > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute -left-2 top-0 h-full w-px bg-slate-200 dark:bg-slate-700"
                    />
                  ) : null}
                  {row.forkFrom ? (
                    <div className="my-2 flex items-center gap-2" aria-label={`Alternative branch from: ${row.forkFrom}`}>
                      <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                      <span className="max-w-[80%] truncate text-[10px] font-medium text-slate-400 dark:text-slate-500">
                        ↳ Branch from: “{row.forkFrom}”
                      </span>
                      <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
                    </div>
                  ) : index > 0 ? (
                    <div className="mx-auto h-4 w-px bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
                  ) : null}
                  {chip ? (
                    <div className="mb-1 flex justify-center" aria-hidden="true">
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
                  {kind === 'decision' ? (
                    <span
                      aria-hidden="true"
                      className="mx-auto -mb-1.5 block h-3 w-3 rotate-45 border-2 border-amber-500 bg-amber-300 shadow-sm dark:border-amber-400 dark:bg-amber-500"
                    />
                  ) : null}
                  <div
                    className={cn(
                      'mx-auto w-full border px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)]',
                      kind === 'start' || kind === 'endpoint' ? 'rounded-full text-center' : 'rounded-xl',
                      KIND_STYLES[kind],
                      kind === 'decision' && 'border-2',
                    )}
                  >
                    <span className="mb-1 block text-[9px] font-bold tracking-[0.14em] opacity-70">
                      {KIND_BADGE[kind]}
                    </span>
                    <p className={cn('text-[13px] leading-snug', kind === 'decision' ? 'font-bold' : 'font-medium')}>
                      {node.text}
                    </p>
                  </div>
                  {index < rows.length - 1 && depth === 0 ? <div className="h-2" /> : null}
                </div>
              );
            })}
          </div>
          <p className="mx-auto mt-4 flex max-w-xl flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-[10px] font-medium text-slate-400 dark:text-slate-500">
            <span><span className="mr-1 inline-block h-2 w-3 rounded-full bg-[#203B5E]" />Start</span>
            <span><span className="mr-1 inline-block h-2 w-2 rotate-45 bg-amber-300 ring-1 ring-amber-600" />Decision (diamond)</span>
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
