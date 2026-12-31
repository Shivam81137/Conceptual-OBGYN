import { describe, expect, it } from 'vitest';
import { MODULE_FLOWCHARTS } from './moduleFlowcharts';

const MODULE_IDS = Array.from({ length: 41 }, (_, i) => String(i + 1).padStart(2, '0'));
const KINDS = new Set(['start', 'assess', 'decision', 'action', 'emergency', 'endpoint']);

describe('moduleFlowcharts', () => {
  it('provides at least one flowchart for every module 01-41', () => {
    for (const id of MODULE_IDS) {
      expect(MODULE_FLOWCHARTS[id]?.length, `module ${id}`).toBeGreaterThanOrEqual(1);
    }
  });

  it('has well-formed trees for every flowchart', () => {
    for (const id of MODULE_IDS) {
      for (const chart of MODULE_FLOWCHARTS[id]) {
        expect(chart.title.trim().length, `module ${id} title`).toBeGreaterThan(8);
        const ids = chart.nodes.map((n) => n.id);
        expect(new Set(ids).size, `module ${id} duplicate ids`).toBe(ids.length);
        const byId = new Map(chart.nodes.map((n) => [n.id, n]));
        const seen = new Set<string>();
        for (const node of chart.nodes) {
          expect(KINDS.has(node.kind), `module ${id} kind`).toBe(true);
          expect(node.text.trim().length, `module ${id} text`).toBeGreaterThan(5);
          expect(/\?\s*$/.test(node.text) && node.kind !== 'decision', `module ${id} stray question`).toBe(false);
          if (node.parent) {
            expect(seen.has(node.parent), `module ${id} parent order`).toBe(true);
            const parent = byId.get(node.parent);
            if (parent?.kind === 'decision') {
              expect(node.branch, `module ${id} decision branch label`).toBeTruthy();
            }
          }
          seen.add(node.id);
        }
        expect(chart.nodes.some((n) => n.kind === 'start'), `module ${id} start`).toBe(true);
        expect(chart.nodes.some((n) => n.kind === 'endpoint' || n.kind === 'emergency'), `module ${id} end`).toBe(true);
      }
    }
  });
});
