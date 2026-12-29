// Builds the self-contained server retrieval corpus used by the OBGYN AI
// Studio from the finalized module JSON bundled into the client
// (client/src/data/final-modules/module-NN.json).
//
// The client JSON is generated from FINAL_MODULES/*.txt by
// scripts/build-app-module-content.mjs. This script only projects the fields
// the server needs (module title/source + the 11 sections and their blocks) so
// the API can answer from the same verified course text instead of a small
// hard-coded topic list.
//
// Usage: node scripts/build-ai-module-corpus.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const sourceDir = join(root, 'client', 'src', 'data', 'final-modules');
const outFile = join(root, 'server', 'src', 'data', 'obgynModuleCorpus.json');

const compactBlock = (block) => {
  if (!block || typeof block !== 'object') return null;
  switch (block.type) {
    case 'heading':
    case 'subheading':
    case 'paragraph':
    case 'pre':
      return typeof block.text === 'string' ? { type: block.type === 'subheading' ? 'heading' : block.type, text: block.text } : null;
    case 'bullets':
    case 'numbered':
      return Array.isArray(block.items) ? { type: block.type, items: block.items.filter((item) => typeof item === 'string') } : null;
    case 'table':
      return Array.isArray(block.rows)
        ? {
            type: 'table',
            ...(typeof block.title === 'string' && block.title.trim() ? { title: block.title.trim() } : {}),
            rows: block.rows.filter(Array.isArray).map((row) => row.map((cell) => String(cell ?? ''))),
          }
        : null;
    case 'alert':
      return typeof block.text === 'string'
        ? {
            type: 'alert',
            ...(block.kind ? { kind: block.kind } : {}),
            ...(block.title ? { title: block.title } : {}),
            text: block.text,
          }
        : null;
    default:
      return null;
  }
};

const index = JSON.parse(readFileSync(join(sourceDir, 'index.json'), 'utf8'));
const modules = [];

for (const entry of index) {
  const full = JSON.parse(readFileSync(join(sourceDir, `module-${entry.num}.json`), 'utf8'));
  const sections = (full.sections ?? [])
    .map((section) => ({
      num: String(section.num),
      title: String(section.title),
      blocks: (section.blocks ?? []).map(compactBlock).filter(Boolean),
    }))
    .filter((section) => section.blocks.length > 0);

  modules.push({
    num: String(full.num),
    title: String(full.title),
    ...(typeof full.sourceTag === 'string' && full.sourceTag.trim() ? { sourceTag: full.sourceTag.trim() } : {}),
    sections,
  });
}

const payload = { modules };
mkdirSync(join(root, 'server', 'src', 'data'), { recursive: true });
writeFileSync(outFile, JSON.stringify(payload), 'utf8');

const sectionCount = modules.reduce((sum, module) => sum + module.sections.length, 0);
const blockCount = modules.reduce(
  (sum, module) => sum + module.sections.reduce((inner, section) => inner + section.blocks.length, 0),
  0,
);
console.log(
  `Wrote ${outFile}: ${modules.length} modules, ${sectionCount} sections, ${blockCount} blocks, ${JSON.stringify(payload).length} bytes`,
);
