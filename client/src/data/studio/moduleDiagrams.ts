/**
 * Curated schematic diagrams for the body sections (01–10) of each PG module's
 * Visual Concept Notes. Section 11 keeps its management flowchart
 * (moduleFlowcharts.ts); these diagrams complement it with mechanism chains,
 * classifications, diagnostic thresholds, timelines and comparisons.
 *
 * Content rule: every diagram is derived only from that module's own finalized
 * text (client/src/data/final-modules/module-NN.json), its overview, or its
 * Section 11 flowchart — no invented doses, thresholds or citations. Each
 * diagram carries an internal `source` attribution naming the module section
 * it was drawn from. See MODULE_DIAGRAMS_AUDIT.md.
 *
 * Data lives in per-module JSON chunks (client/src/data/module-diagrams/)
 * loaded lazily with the notes, so the initial bundle does not grow.
 */

export type DiagramKind =
  | 'causal-chain'
  | 'cascade'
  | 'timeline'
  | 'cycle'
  | 'classification'
  | 'comparison'
  | 'threshold-scale'
  | 'algorithm';

export interface DiagramNode {
  label: string;
  detail?: string;
}

export interface ModuleDiagram {
  title: string;
  kind: DiagramKind;
  /** Finalized section number this diagram belongs to: "01"–"10". */
  section: string;
  caption: string;
  /** Internal attribution, e.g. "Module 07 · Section 08 (Diagnosis)". */
  source: string;
  nodes: DiagramNode[];
  /** Optional labels for the arrows between sequential nodes. */
  edgeLabels?: string[];
}

export const DIAGRAM_KIND_LABELS: Record<DiagramKind, string> = {
  'causal-chain': 'Mechanism chain',
  cascade: 'Cascade',
  timeline: 'Timeline',
  cycle: 'Cycle',
  classification: 'Classification',
  comparison: 'Comparison',
  'threshold-scale': 'Threshold scale',
  algorithm: 'Diagnostic pathway',
};

const loaders = new Map<string, () => Promise<{ default: ModuleDiagram[] }>>();
for (const [path, load] of Object.entries(
  import.meta.glob<{ default: ModuleDiagram[] }>('../module-diagrams/diagram-*.json'),
)) {
  const match = /diagram-(\d{2})\.json$/.exec(path);
  if (match) loaders.set(match[1], load);
}

const cache = new Map<string, Promise<ModuleDiagram[]>>();

/** Load one module's diagrams as a lazy chunk; resolves [] on any failure. */
export function fetchModuleDiagrams(num: number): Promise<ModuleDiagram[]> {
  const key = String(num).padStart(2, '0');
  const hit = cache.get(key);
  if (hit) return hit;
  const load = loaders.get(key);
  if (!load) return Promise.resolve([]);
  const promise = load()
    .then((mod) => (Array.isArray(mod.default) ? mod.default : []))
    .catch((error: unknown) => {
      cache.delete(key);
      console.error(`Failed to load diagrams for module ${key}`, error);
      return [];
    });
  cache.set(key, promise);
  return promise;
}
