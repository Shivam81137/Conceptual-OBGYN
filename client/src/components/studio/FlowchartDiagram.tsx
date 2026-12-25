import { useEffect, useMemo, useRef, useState } from 'react';
import { Expand, FileText, Maximize2, Minimize2, Network, ZoomIn, ZoomOut } from 'lucide-react';
import type { FinalFlowGraph } from '@/lib/finalModule';
import { cn } from '@/lib/utils';

const wrapText = (text: string, maxChars: number): string[] => {
  const words = text.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (const w of words) {
    if (w.length <= maxChars) tokens.push(w);
    else for (let i = 0; i < w.length; i += maxChars) tokens.push(w.slice(i, i + maxChars));
  }
  const lines: string[] = [];
  let cur = '';
  for (const w of tokens) {
    if (cur && `${cur} ${w}`.length > maxChars) {
      lines.push(cur);
      cur = w;
    } else {
      cur = cur ? `${cur} ${w}` : w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [text];
};

interface LaidNode {
  id: string;
  text: string;
  decision: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  lines: string[];
  layer: number;
}

const layoutGraph = (graph: FinalFlowGraph) => {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const layerOf = new Map<string, number>();
  for (const n of graph.nodes) layerOf.set(n.id, 0);
  // Longest-path layering (bounded passes guard against cycles).
  for (let pass = 0; pass < graph.nodes.length + 1; pass++) {
    let changed = false;
    for (const e of graph.edges) {
      if (!byId.has(e.from) || !byId.has(e.to)) continue;
      const want = (layerOf.get(e.from) ?? 0) + 1;
      if (want > (layerOf.get(e.to) ?? 0)) {
        layerOf.set(e.to, want);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const layers = new Map<number, FinalFlowGraph['nodes']>();
  for (const n of graph.nodes) {
    const l = layerOf.get(n.id) ?? 0;
    if (!layers.has(l)) layers.set(l, []);
    layers.get(l)!.push(n);
  }
  const laid = new Map<string, LaidNode>();
  let y = 12;
  let maxW = 0;
  const layerList = [...layers.entries()].sort((a, b) => a[0] - b[0]);
  const prepared: { layer: number; nodes: LaidNode[]; rowH: number }[] = [];
  for (const [layer, nodes] of layerList) {
    const ordered = [...nodes].sort((a, b) => a.cx - b.cx);
    const items: LaidNode[] = ordered.map((n) => {
      const maxChars = n.decision ? 17 : 32;
      const lines = wrapText(n.text, maxChars);
      const longest = Math.max(...lines.map((l) => l.length), 8);
      const baseW = Math.min(320, Math.max(150, longest * 7.4 + 26));
      const w = n.decision ? Math.min(360, baseW * 1.3) : baseW;
      const h = lines.length * 15 + 22;
      return { id: n.id, text: n.text, decision: n.decision, x: 0, y: 0, w, h, lines, layer };
    });
    const rowH = Math.max(...items.map((i) => i.h), 40);
    prepared.push({ layer, nodes: items, rowH });
    maxW = Math.max(maxW, items.reduce((s, i) => s + i.w, 0) + (items.length - 1) * 26 + 24);
  }
  for (const row of prepared) {
    const totalW = row.nodes.reduce((s, i) => s + i.w, 0) + (row.nodes.length - 1) * 26;
    let x = Math.max(12, (maxW - totalW) / 2);
    for (const item of row.nodes) {
      item.x = x;
      item.y = y;
      laid.set(item.id, item);
      x += item.w + 26;
    }
    y += row.rowH + 54;
  }
  return { laid, width: maxW + 24, height: y + 8 };
};

/** Professional clinical flowchart (design-system alias). */
export const ClinicalFlowchart = FlowchartDiagram;

interface FlowchartDiagramProps {
  label?: string;
  ascii: string;
  graph: FinalFlowGraph;
  defaultExpanded?: boolean;
}

/** Visual flowchart rendered from the extracted node/edge graph, with an
 *  ASCII-original fallback toggle. Weak extractions fall back to ASCII. */
export function FlowchartDiagram({ label, ascii, graph, defaultExpanded = true }: FlowchartDiagramProps) {
  const [scale, setScale] = useState(1);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [showAscii, setShowAscii] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLElement>(null);

  const usable = graph.nodes.length >= 3 && graph.edges.length >= 2 && graph.quality !== 'poor';
  const { laid, width, height } = useMemo(() => layoutGraph(graph), [graph]);

  const fit = () => {
    const el = scrollRef.current;
    if (!el || width === 0) return;
    setScale(Math.max(0.35, Math.min(1.6, el.clientWidth / width)));
  };

  // Full-size by default: fit the chart to the container width on mount.
  useEffect(() => {
    const raf = requestAnimationFrame(() => fit());
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <figure ref={figureRef} className="overflow-hidden rounded-2xl border border-slate-900/[0.08] bg-white/85 shadow-sm backdrop-blur dark:border-white/[0.1] dark:bg-slate-950/70 [&:fullscreen]:overflow-auto [&:fullscreen]:bg-white dark:[&:fullscreen]:bg-slate-950">
      <figcaption className="flex flex-wrap items-center gap-2 border-b border-slate-900/[0.06] px-3.5 py-2.5 dark:border-white/[0.08]">
        <Network className="h-4 w-4 text-teal-600 dark:text-teal-300" aria-hidden="true" />
        <span className="min-w-0 basis-full text-[12px] font-semibold text-slate-800 dark:text-slate-100">
          {label || 'Clinical pathway'}
        </span>
        <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[9.5px] font-semibold text-teal-700 dark:text-teal-300">
          {usable ? `${graph.nodes.length} nodes · ${graph.edges.length} links` : 'Flowchart (text original)'}
        </span>
        {usable ? (
          <span className="flex items-center gap-1">
            <button type="button" aria-label="Zoom out" onClick={() => setScale((s) => Math.max(0.35, +(s - 0.15).toFixed(2)))} className="rounded-lg border border-slate-900/10 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10">
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button type="button" aria-label="Zoom in" onClick={() => setScale((s) => Math.min(2.2, +(s + 0.15).toFixed(2)))} className="rounded-lg border border-slate-900/10 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10">
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button type="button" onClick={fit} className="rounded-lg border border-slate-900/10 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10">
              Fit
            </button>
            <button
              type="button"
              aria-label="View flowchart full screen"
              onClick={() => {
                figureRef.current?.requestFullscreen?.().catch(() => undefined);
              }}
              className="rounded-lg border border-slate-900/10 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <Expand className="h-3.5 w-3.5" />
            </button>
            <button type="button" aria-label={expanded ? 'Collapse flowchart' : 'Expand flowchart'} onClick={() => setExpanded((v) => !v)} className="rounded-lg border border-slate-900/10 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10">
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </span>
        ) : null}
        <button
          type="button"
          aria-pressed={showAscii}
          onClick={() => setShowAscii((v) => !v)}
          className={cn(
            'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold',
            showAscii
              ? 'border-teal-600/40 bg-teal-500/15 text-teal-700 dark:text-teal-200'
              : 'border-slate-900/10 text-slate-600 hover:bg-slate-100 dark:border-white/15 dark:text-slate-300 dark:hover:bg-white/10',
          )}
        >
          <FileText className="h-3.5 w-3.5" /> Original
        </button>
      </figcaption>

      {usable && !showAscii ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-900/[0.05] px-3.5 py-1.5 text-[10px] font-medium text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-full bg-[#1e3a5f]" /> Start</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rotate-45 bg-amber-300 ring-1 ring-amber-600" /> Decision</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded bg-teal-100 ring-1 ring-teal-600" /> Assessment / investigation</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded bg-rose-100 ring-1 ring-rose-600" /> Emergency / escalation</span>
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded bg-emerald-100 ring-1 ring-emerald-600" /> Endpoint</span>
        </div>
      ) : null}

      {!usable ? (
        <details className="group">
          <summary className="cursor-pointer px-3.5 py-2.5 text-[11.5px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">
            Source pathway (text original) — this pathway is preserved verbatim from the module text.
          </summary>
          <pre className="max-h-[520px] overflow-auto border-t border-slate-900/[0.06] bg-slate-950/[0.03] p-3 font-mono text-[10.5px] leading-relaxed text-slate-700 dark:border-white/[0.08] dark:bg-black/30 dark:text-slate-200">
            {ascii}
          </pre>
        </details>
      ) : showAscii ? (
        <pre className="max-h-[520px] overflow-auto bg-slate-950/[0.03] p-3 font-mono text-[10.5px] leading-relaxed text-slate-700 dark:bg-black/30 dark:text-slate-200">
          {ascii}
        </pre>
      ) : (
        <div
          ref={scrollRef}
          className={cn('overflow-auto transition-[max-height] duration-300', expanded ? 'max-h-none' : 'max-h-[440px]')}
        >
          <svg
            role="img"
            aria-label={label || 'Clinical flowchart'}
            viewBox={`0 0 ${width} ${height}`}
            width={width * scale}
            height={height * scale}
            className="block"
          >
            <defs>
              <marker id="fc-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 z" fill="#64748b" />
              </marker>
            </defs>
            {graph.edges.map((e, idx) => {
              const a = laid.get(e.from);
              const b = laid.get(e.to);
              if (!a || !b) return null;
              const x1 = a.x + a.w / 2;
              const y1 = a.y + a.h;
              const x2 = b.x + b.w / 2;
              const y2 = b.y;
              const midY = y1 + Math.max(18, (y2 - y1) / 2);
              const labelText = e.label?.trim();
              const chip = labelText ? labelText.slice(0, 18) : '';
              const chipW = chip.length * 6.4 + 12;
              return (
                <g key={idx}>
                  <path
                    d={`M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2 - 2}`}
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1.6"
                    markerEnd="url(#fc-arrow)"
                  />
                  {chip ? (
                    <g>
                      <rect
                        x={x2 - chipW / 2}
                        y={midY - 8}
                        width={chipW}
                        height="16"
                        rx="8"
                        fill={chip === 'YES' ? '#dcfce7' : chip === 'NO' ? '#fee2e2' : '#f1f5f9'}
                        stroke={chip === 'YES' ? '#16a34a' : chip === 'NO' ? '#dc2626' : '#94a3b8'}
                      />
                      <text x={x2} y={midY + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#334155">
                        {chip}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
            {[...laid.values()].map((n) => {
              const cx = n.x + n.w / 2;
              const cy = n.y + n.h / 2;
              if (n.decision) {
                return (
                  <g key={n.id}>
                    <polygon
                      points={`${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + n.h} ${n.x},${cy}`}
                      fill="#fef3c7"
                      stroke="#d97706"
                      strokeWidth="1.8"
                    />
                    <text x={cx} y={cy} textAnchor="middle" fontSize="11.5" fill="#1e293b">
                      {n.lines.map((l, li) => (
                        <tspan key={li} x={cx} dy={li === 0 ? -(n.lines.length - 1) * 7.5 + 4 : 15}>
                          {l}
                        </tspan>
                      ))}
                    </text>
                    <title>{n.text}</title>
                  </g>
                );
              }
              const isStart = n.layer === 0;
              const isEnd = !graph.edges.some((e) => e.from === n.id);
              const isEmergency = /emergency|urgent|resuscitat|call for help|immediate|critical care|crash/i.test(n.text);
              const isDiagnostic = /diagnos|investigat|screen|confirm|assess|examine|test|measure/i.test(n.text);
              const fill = isStart ? '#1e3a5f' : isEmergency ? '#fee2e2' : isEnd ? '#dcfce7' : isDiagnostic ? '#ccfbf1' : '#ffffff';
              const stroke = isStart ? '#1e3a5f' : isEmergency ? '#dc2626' : isEnd ? '#16a34a' : isDiagnostic ? '#0d9488' : '#94a3b8';
              return (
                <g key={n.id}>
                  <rect
                    x={n.x}
                    y={n.y}
                    width={n.w}
                    height={n.h}
                    rx={isStart || isEnd ? n.h / 2 : 12}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth="1.8"
                  />
                  <text x={cx} y={cy - 2} textAnchor="middle" fontSize="11.5" fill={isStart ? '#ffffff' : '#1e293b'}>
                    {n.lines.map((l, li) => (
                      <tspan key={li} x={cx} dy={li === 0 ? -(n.lines.length - 1) * 7.5 : 15}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                  <title>{n.text}</title>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </figure>
  );
}
