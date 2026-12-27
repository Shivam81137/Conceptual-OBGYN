import { GitBranch } from 'lucide-react';
import type { FlowKind, ModuleFlowchart as ModuleFlowchartData } from '@/data/studio/moduleFlowcharts';
import { cn } from '@/lib/utils';

const STYLE: Record<FlowKind, { card: string; badge: string; label: string }> = {
  start: {
    card: 'border-[#203B5E] bg-[#203B5E] text-white',
    badge: 'bg-white/15 text-white/85',
    label: 'START',
  },
  assess: {
    card: 'border-[#138F83]/45 bg-[#EAF6F4] text-[#123B3A] dark:border-teal-400/40 dark:bg-teal-500/10 dark:text-teal-50',
    badge: 'bg-[#138F83]/10 text-[#0F6F66] dark:bg-teal-400/15 dark:text-teal-200',
    label: 'ASSESS',
  },
  decision: {
    card: 'border-amber-400 border-2 bg-[#FFF8E7] text-[#3B2A05] dark:border-amber-400/60 dark:bg-amber-500/10 dark:text-amber-50',
    badge: 'bg-amber-500/15 text-[#92400E] dark:bg-amber-400/15 dark:text-amber-200',
    label: 'DECIDE',
  },
  action: {
    card: 'border-[#D7E1EC] bg-white text-[#263445] dark:border-white/15 dark:bg-slate-900 dark:text-slate-100',
    badge: 'bg-[#EAF2FC] text-[#203B5E] dark:bg-white/10 dark:text-slate-200',
    label: 'STEP',
  },
  emergency: {
    card: 'border-rose-300 bg-[#FDF0F1] text-[#641220] dark:border-rose-400/40 dark:bg-rose-500/10 dark:text-rose-50',
    badge: 'bg-rose-500/10 text-rose-700 dark:bg-rose-400/15 dark:text-rose-200',
    label: 'URGENT',
  },
  endpoint: {
    card: 'border-emerald-300 bg-[#ECF8F0] text-[#14532D] dark:border-emerald-400/40 dark:bg-emerald-500/10 dark:text-emerald-50',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-200',
    label: 'END',
  },
};

interface Row {
  node: ModuleFlowchartData['nodes'][number];
  depth: number;
  isFirst: boolean;
}

/** Clean top-down decision tree rendered from curated node/parent data. */
export function ModuleFlowchart({
  chart,
  index,
  total,
}: {
  chart: ModuleFlowchartData;
  index: number;
  total: number;
}) {
  const byId = new Map(chart.nodes.map((n) => [n.id, n]));
  const rows: Row[] = [];
  let first = true;
  for (const node of chart.nodes) {
    let depth = 0;
    let parent = node.parent;
    const seen = new Set<string>([node.id]);
    while (parent && byId.has(parent) && !seen.has(parent)) {
      seen.add(parent);
      depth += 1;
      parent = byId.get(parent)?.parent ?? null;
    }
    rows.push({ node, depth, isFirst: first });
    first = false;
  }

  return (
    <figure
      data-module-flowchart
      className="overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-white/90 shadow-sm dark:border-white/[0.1] dark:bg-slate-950/70"
      aria-label={chart.title}
    >
      <figcaption className="flex flex-wrap items-center gap-2 border-b border-slate-900/[0.06] bg-[#F7FAFC] px-4 py-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
        <GitBranch className="h-4 w-4 shrink-0 text-[#138F83] dark:text-teal-300" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-[13.5px] font-bold text-[#203B5E] dark:text-slate-100">
          {chart.title}
        </span>
        {total > 1 ? (
          <span className="rounded-full bg-[#203B5E]/[0.07] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#203B5E] dark:bg-white/10 dark:text-slate-200">
            {index + 1} / {total}
          </span>
        ) : null}
      </figcaption>

      <div className="px-3 py-4 sm:px-6 sm:py-5">
        <div className="mx-auto flex max-w-3xl flex-col">
          {rows.map(({ node, depth, isFirst }) => {
            const style = STYLE[node.kind];
            const indent = Math.min(depth, 3) * 14;
            const chip = node.branch?.trim();
            return (
              <div
                key={node.id}
                className="relative"
                style={indent ? { marginLeft: indent } : undefined}
              >
                {!isFirst ? (
                  <div className="flex flex-col items-center" aria-hidden="true">
                    <span className="h-3 w-px bg-slate-300 dark:bg-slate-600" />
                  </div>
                ) : null}
                {chip ? (
                  <div className="mb-1 flex justify-center" aria-hidden="true">
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide',
                        /^yes$/i.test(chip) && 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
                        /^no$/i.test(chip) && 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
                        !/^yes$/i.test(chip) && !/^no$/i.test(chip) && 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
                      )}
                    >
                      {chip}
                    </span>
                  </div>
                ) : null}
                <div
                  data-flow-node={node.kind}
                  className={cn(
                    'w-full border px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.05)] sm:px-4 sm:py-3',
                    node.kind === 'start' || node.kind === 'endpoint' ? 'rounded-2xl' : 'rounded-xl',
                    style.card,
                    depth > 0 && 'border-l-4',
                  )}
                >
                  <span
                    className={cn(
                      'mb-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-bold tracking-[0.12em]',
                      style.badge,
                    )}
                  >
                    {style.label}
                  </span>
                  <p className="text-[13px] leading-snug sm:text-[13.5px]">
                    {node.kind === 'decision' ? (
                      <span className="font-semibold">{node.text}</span>
                    ) : (
                      node.text
                    )}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mx-auto mt-5 flex max-w-2xl flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-center text-[11px] font-medium text-slate-500 sm:text-xs dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-full bg-[#203B5E]" /> Start
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-sm bg-[#EAF6F4] ring-1 ring-[#138F83]/60" /> Assess
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[#FFF8E7] ring-1 ring-amber-500" /> Decision
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-sm bg-white ring-1 ring-slate-300" /> Step
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-sm bg-[#FDF0F1] ring-1 ring-rose-400" /> Urgent
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-3 rounded-full bg-[#ECF8F0] ring-1 ring-emerald-500" /> Endpoint
          </span>
        </p>
      </div>
    </figure>
  );
}
