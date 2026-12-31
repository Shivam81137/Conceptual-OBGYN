import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ModuleDiagram } from './moduleDiagrams';

const root = join(__dirname, '..', '..', '..', '..');
const MODULE_IDS = Array.from({ length: 45 }, (_, i) => String(i + 1).padStart(2, '0'));
const KINDS = new Set([
  'causal-chain',
  'cascade',
  'timeline',
  'cycle',
  'classification',
  'comparison',
  'threshold-scale',
  'algorithm',
]);

interface IndexModule {
  num: string;
  title: string;
  sections: { num: string; title: string; blocks: number }[];
}

const index = JSON.parse(
  readFileSync(join(root, 'client', 'src', 'data', 'final-modules', 'index.json'), 'utf8'),
) as IndexModule[];
const indexByNum = new Map(index.map((m) => [m.num, m]));

function loadDiagrams(num: string): ModuleDiagram[] {
  return JSON.parse(
    readFileSync(join(root, 'client', 'src', 'data', 'module-diagrams', `diagram-${num}.json`), 'utf8'),
  ) as ModuleDiagram[];
}

describe('moduleDiagrams', () => {
  it('provides at least two diagrams for every module 01-45', () => {
    let total = 0;
    for (const id of MODULE_IDS) {
      const diagrams = loadDiagrams(id);
      expect(diagrams.length, `module ${id} diagram count`).toBeGreaterThanOrEqual(2);
      total += diagrams.length;
    }
    expect(total).toBeGreaterThanOrEqual(100);
  });

  it('places every diagram in a real, non-empty body section with matching source attribution', () => {
    for (const id of MODULE_IDS) {
      const sections = new Map(indexByNum.get(id)?.sections.map((s) => [s.num, s]));
      for (const diagram of loadDiagrams(id)) {
        const section = sections.get(diagram.section);
        expect(section, `module ${id} section ${diagram.section}`).toBeTruthy();
        expect(diagram.section, `module ${id} not section 11`).not.toBe('11');
        expect(section?.blocks, `module ${id} section ${diagram.section} non-empty`).toBeGreaterThan(0);
        expect(diagram.source).toBe(`Module ${id} · Section ${diagram.section} (${section?.title})`);
      }
    }
  });

  it('has well-formed, uniquely titled diagrams with bounded node text', () => {
    for (const id of MODULE_IDS) {
      const titles = new Set<string>();
      for (const diagram of loadDiagrams(id)) {
        expect(KINDS.has(diagram.kind), `module ${id} kind`).toBe(true);
        expect(diagram.title.trim().length, `module ${id} title`).toBeGreaterThan(8);
        expect(titles.has(diagram.title), `module ${id} duplicate title`).toBe(false);
        titles.add(diagram.title);
        expect(diagram.caption.trim().length, `module ${id} caption`).toBeGreaterThan(20);
        expect(diagram.nodes.length, `module ${id} node count`).toBeGreaterThanOrEqual(3);
        expect(diagram.nodes.length, `module ${id} node count`).toBeLessThanOrEqual(7);
        for (const node of diagram.nodes) {
          expect(node.label.trim().length, `module ${id} node label`).toBeGreaterThan(1);
          expect(node.label.length, `module ${id} node label bound`).toBeLessThanOrEqual(70);
          expect((node.detail ?? '').length, `module ${id} node detail bound`).toBeLessThanOrEqual(160);
        }
        if (diagram.edgeLabels) {
          expect(diagram.edgeLabels.length, `module ${id} edgeLabels`).toBe(diagram.nodes.length - 1);
        }
        if (diagram.kind === 'algorithm') {
          // Decision steps are phrased as questions so the renderer can style them.
          const decisions = diagram.nodes.filter((n) => /\?\s*$/.test(n.label));
          expect(decisions.length, `module ${id} algorithm decisions`).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });

  it('only uses numeric values that appear in the module source text', () => {
    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/[–—]/g, '-')
        .replace(/,/g, '')
        .replace(/[^0-9a-z.+%/<>=-]/g, '');
    for (const id of MODULE_IDS) {
      const source = normalize(
        readFileSync(join(root, 'client', 'src', 'data', 'final-modules', `module-${id}.json`), 'utf8'),
      );
      for (const diagram of loadDiagrams(id)) {
        const text = [diagram.title, diagram.caption, ...diagram.nodes.flatMap((n) => [n.label, n.detail ?? ''])].join(
          ' ',
        );
        for (const token of new Set(text.match(/\d+(?:\.\d+)?(?:\+\d)?%?/g) ?? [])) {
          expect(source.includes(normalize(token)), `module ${id} numeric token ${token} in "${diagram.title}"`).toBe(
            true,
          );
        }
      }
    }
  });
});
