// Parses the finalized 11-section TXT library in FINAL_MODULES/ into structured
// JSON consumed by the localhost app (client/public/final-modules/module-NN.json).
// Each module JSON carries the exact 11 sections as parsed blocks (headings,
// paragraphs, bullets, tables, diagrams) plus a node/edge graph extracted from
// every ASCII diagram so the UI can render real visual flowcharts (with the
// original ASCII kept as a fallback view).
//
// Usage: node scripts/build-app-module-content.mjs

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const srcDir = join(root, 'FINAL_MODULES');
const outDir = join(root, 'client', 'public', 'final-modules');
mkdirSync(outDir, { recursive: true });

const HEADINGS = [
  '01. Topic / Clinical Overview',
  '02. Definition',
  '03. Incidence',
  '04. Prevalence',
  '05. Risk Factors',
  '06. Pathophysiology',
  '07. Clinical Features',
  '08. Diagnosis',
  '09. Laboratory Investigations',
  '10. Management',
  '11. Management Flowchart',
];

const clean = (s) => s.replace(/\s+/g, ' ').trim();
const isBlank = (l) => !l.trim();

/* ------------------------------------------------------------------ */
/* ASCII diagram -> graph                                             */
/* ------------------------------------------------------------------ */

const borderRuns = (line) => {
  const runs = [];
  const re = /\+[-=+]+\+/g;
  let m;
  while ((m = re.exec(line)) !== null) {
    runs.push({ x0: m.index, x1: m.index + m[0].length - 1 });
  }
  return runs;
};

const parseDiagramGraph = (ascii) => {
  const lines = ascii.replace(/\r\n/g, '\n').split('\n');
  const nodes = [];
  const usedLines = new Set();

  // Box nodes from +---+ borders.
  for (let i = 0; i < lines.length; i++) {
    const runs = borderRuns(lines[i]);
    if (!runs.length) continue;
    for (const run of runs) {
      if (nodes.some((n) => n.top === i && n.x0 === run.x0)) continue;
      // A "top" border is followed by a content row starting (after spaces)
      // with '|' or by another border; bottoms are handled by their own top.
      let bottom = -1;
      for (let j = i + 1; j < Math.min(lines.length, i + 30); j++) {
        const below = borderRuns(lines[j]);
        if (below.some((b) => b.x0 <= run.x1 && b.x1 >= run.x0)) {
          bottom = j;
          break;
        }
      }
      if (bottom < 0 || bottom === i + 1) continue;
      const text = lines
        .slice(i + 1, bottom)
        .map((l) => l.slice(run.x0 + 1, run.x1).replace(/\|/g, ' ').trim())
        .filter(Boolean)
        .join(' ');
      if (!clean(text)) continue;
      nodes.push({
        id: `n${nodes.length}`,
        text: clean(text),
        x0: run.x0,
        x1: run.x1,
        cx: (run.x0 + run.x1) / 2,
        top: i,
        bottom,
        kind: 'box',
      });
      for (let j = i; j <= bottom; j++) usedLines.add(j);
    }
  }

  // Bracket nodes: [Some label]
  for (let i = 0; i < lines.length; i++) {
    if (usedLines.has(i)) continue;
    const m = /^\s*\[(.+)\]\s*$/.exec(lines[i]);
    if (!m || borderRuns(lines[i]).length) continue;
    const x0 = lines[i].indexOf('[');
    nodes.push({
      id: `n${nodes.length}`,
      text: clean(m[1]),
      x0,
      x1: lines[i].lastIndexOf(']'),
      cx: (x0 + lines[i].lastIndexOf(']')) / 2,
      top: i,
      bottom: i,
      kind: 'bracket',
    });
    usedLines.add(i);
  }

  // Plain-text nodes: leftover non-structural lines in the diagram region.
  let pending = null;
  const flushPlain = () => {
    if (pending && pending.lines.length) {
      const text = clean(pending.lines.join(' '));
      if (text.length >= 8) {
        const x0 = Math.min(...pending.lines.map((l) => l.indexOf(l.trim())));
        nodes.push({
          id: `n${nodes.length}`,
          text,
          x0,
          x1: x0 + text.length,
          cx: x0 + text.length / 2,
          top: pending.from,
          bottom: pending.to,
          kind: 'text',
        });
      }
    }
    pending = null;
  };
  for (let i = 0; i < lines.length; i++) {
    if (usedLines.has(i) || !lines[i].trim()) {
      flushPlain();
      continue;
    }
    const t = lines[i].trim();
    const structuralOnly =
      /^[|v+\-=\s]+$/.test(t) ||
      /^\|?\s*v\s*$/.test(t) ||
      /^\|?\s*(YES|NO)(\s*\|\s*(YES|NO))?\s*\|?\s*$/.test(t) ||
      /^v(\s+v)+$/.test(t);
    if (structuralOnly || borderRuns(lines[i]).length) {
      flushPlain();
      continue;
    }
    if (!pending) pending = { lines: [], from: i, to: i };
    pending.lines.push(lines[i]);
    pending.to = i;
  }
  flushPlain();

  // Drop text nodes that are really labels/headings glued to a box edge, and
  // any fragment nodes left over from connector rows ("v", "YES NO v v", "|").
  const isFragment = (n) => {
    const t = n.text.trim();
    if (/^[|v+\-=\s]+$/i.test(t)) return true;
    if (/^(YES|NO|v|\|)+$/i.test(t.replace(/\s+/g, ''))) return true;
    if (n.kind === 'text' && t.split(/\s+/).length < 2 && t.length < 12) return true;
    return false;
  };
  const kept = nodes.filter((n) => !isFragment(n) && n.text.trim().length >= 4);
  kept.forEach((n, i) => (n.id = `n${i}`));
  const byId = new Map(kept.map((n) => [n.id, n]));

  // Edges from vertical connectors below each node.
  const edges = [];
  const seenEdge = new Set();
  const addEdge = (from, to, label) => {
    if (!from || !to || from.id === to.id) return;
    const key = `${from.id}->${to.id}:${(label || '').toUpperCase()}`;
    if (seenEdge.has(key)) return;
    seenEdge.add(key);
    edges.push({ from: from.id, to: to.id, ...(label ? { label } : {}) });
  };
  const labelNear = (fromLine, toLine, col) => {
    const words = [];
    for (let j = fromLine; j <= toLine; j++) {
      const seg = (lines[j] || '').slice(Math.max(0, col - 16), col + 17);
      const m = seg.match(/\b(YES|NO)\b/i);
      if (m) return m[1].toUpperCase();
      for (const w of seg.replace(/[|v+]/g, ' ').split(/\s+/)) {
        if (/^[A-Za-z][A-Za-z/-]{2,}$/.test(w)) words.push(w);
      }
    }
    return words.slice(0, 3).join(' ') || undefined;
  };
  for (const a of kept) {
    const scanTo = Math.min(lines.length - 1, a.bottom + 6);
    const cols = new Set();
    for (let j = a.bottom + 1; j <= scanTo; j++) {
      if (usedLines.has(j) && kept.some((n) => n.top === j)) break;
      const line = lines[j] || '';
      for (let c = a.x0; c <= a.x1; c++) {
        if (line[c] === '|' || line[c] === 'v') cols.add(c);
      }
    }
    for (const c of cols) {
      let best = null;
      for (const b of kept) {
        if (b.top <= a.bottom || b.top > a.bottom + 12) continue;
        if (c >= b.x0 - 2 && c <= b.x1 + 2) {
          if (!best || b.top < best.top) best = b;
        }
      }
      if (!best) {
        let bd = Infinity;
        for (const b of kept) {
          if (b.top <= a.bottom || b.top > a.bottom + 12) continue;
          const d = Math.abs(b.cx - c);
          if (d < bd) {
            bd = d;
            best = b;
          }
        }
        if (bd > 18) best = null;
      }
      if (best) addEdge(a, best, labelNear(a.bottom + 1, best.top - 1, c));
    }
  }
  // Horizontal arrows.
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = /-->|->|=>/.exec(line);
    if (!m) continue;
    const col = m.index;
    const left = kept.filter((n) => n.cx < col && i >= n.top && i <= n.bottom + 16);
    const right = kept.filter((n) => n.cx > col && i >= n.top - 16 && i <= n.bottom + 2);
    if (left.length && right.length) {
      addEdge(left[left.length - 1], right[0], undefined);
    }
  }

  for (const n of kept) {
    const out = edges.filter((e) => e.from === n.id);
    // A decision node needs a real question or YES/NO-labelled branches;
    // plain-text pathway lines are never diamonds (prevents "v" diamonds).
    n.decision =
      /\?/.test(n.text) ||
      (n.kind !== 'text' && out.some((e) => e.label === 'YES' || e.label === 'NO'));
    delete n.top;
    delete n.bottom;
    delete n.x0;
    delete n.x1;
  }
  const quality = kept.some((n) => /YES\s+NO\s+v/i.test(n.text) || /(^|\s)v\s+(YES|NO)\b/i.test(n.text))
    ? 'poor'
    : 'ok';
  return { nodes: kept, edges, quality };
};

/* ------------------------------------------------------------------ */
/* Section block parsing                                              */
/* ------------------------------------------------------------------ */

const isDiagramLabel = (t) =>
  /^\[?(DIAGRAM|FLOWCHART|PATHWAY|ALGORITHM|FIGURE|CHART|CASCADE|TIMELINE|MATRIX|LADDER)\b/i.test(t) ||
  /^Pathway\b/i.test(t) ||
  /^Flowchart\s+\d/i.test(t);

const isTableLine = (l) => {
  const t = l.trim();
  return t.startsWith('|') && (t.match(/\|/g) || []).length >= 3 && !t.includes('+--');
};
const isDiagramLine = (l) => {
  if (!l.trim()) return false;
  if (/\+[-=+]+\+/.test(l)) return true;
  if (/^\s*(-->|->|=>)/.test(l)) return true;
  if (/^\s*v\s*$/.test(l)) return true;
  if (/^\s*v(\s+v)+\s*$/.test(l)) return true;
  if (/^\s*\|[^|]*\|\s*$/.test(l)) return true;
  if (/^\s*\+[-=+]+\s*$/.test(l)) return true;
  return false;
};
const isHeadingLine = (lines, i) => {
  const t = lines[i] ? lines[i].trim() : '';
  if (!t || t.length > 110) return false;
  const next = (lines[i + 1] || '').trim();
  if (/^={3,}$/.test(next) || /^-{3,}$/.test(next)) return true;
  if (/^\d+\.\d+\s+\S/.test(t)) return true;
  if (/^\d+\.\d+\.\d+\s+\S/.test(t)) return true;
  if (/^[A-J]\.\s+\S/.test(t) && !/^(A|B|C|D|E)\.\s+(?:\d|a|an|the)\b/i.test(t)) return true;
  if (/^Table\s+[0-9A-Z]+[:.]/i.test(t)) return true;
  if (/^(Evidence verification record|Visual and clinical label key|Verified sources|Unverified or pending items|Verified evidence synthesis|Additional rapid-recall|Extended rapid-recall|Extended clinical MCQs)/i.test(t)) return true;
  const letters = t.match(/[A-Za-z]/g);
  if (letters && letters.length >= 4 && t === t.toUpperCase() && !/[.!?]$/.test(t) && !t.startsWith('-')) return true;
  return false;
};

const TAG_RE = /\[(?:SOURCE NOTE|CLINICAL EXPLANATION|CURRENT GUIDELINE|RESEARCH EVIDENCE|RED FLAG|CAUTION|FIRST-LINE|HIGH-YIELD)\]\s*/g;
const stripTags = (s) => s.replace(TAG_RE, '').replace(/\s{2,}/g, ' ').trim();

/** Professional-cleanup pass for the APP view (the TXT corpus stays untouched):
 *  - strip bracket editorial tags ([SOURCE NOTE], [CLINICAL EXPLANATION], ...)
 *  - drop Section 01 evidence-record / verified-synthesis meta blocks
 *  - drop flashcard/MCQ blocks from Section 10 (they live in the Flashcards tab)
 *  - drop "Pending verification:" meta paragraphs                     */
const boxTableToRows = (text) => {
  const rows = [];
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t.startsWith('|')) continue;
    const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.replace(/\s+/g, ' ').trim());
    if (cells.length >= 2 && cells.some(Boolean)) rows.push(cells);
  }
  if (rows.length < 2) return null;
  const width = rows[0].length;
  if (!rows.every((r) => r.length === width)) return null;
  return rows;
};

const cleanupBlocks = (secNum, blocks) => {
  let dropRest = false;
  const out = [];
  for (const b of blocks) {
    const headText = b.type === 'heading' ? b.text : '';
    if (
      secNum === '01' &&
      /^(Evidence verification record|Verified evidence synthesis)/i.test(headText)
    ) {
      dropRest = true;
    }
    if (secNum === '10' && /(flashcard|rapid.?recall|extended clinical|clinical vignette|\bMCQ\b)/i.test(headText)) {
      dropRest = true;
    }
    if (dropRest) continue;
    if (b.type === 'heading' && /^[\|\s]*(YES|NO)[\|\s]*(YES|NO)?[\|\s]*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^Pending verification:/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^[\|\s]*(YES|NO)[\|\s]*(YES|NO)?[\|\s]*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^v(\s+v)*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^(?:Q\d+\.|MCQ\s*\d+\.)/.test(b.text) && secNum === '10') continue;
    if (b.type === 'paragraph') out.push({ ...b, text: stripTags(b.text) });
    else if (b.type === 'bullets') out.push({ ...b, items: b.items.map(stripTags) });
    else if (b.type === 'heading') out.push({ ...b, text: stripTags(b.text) });
    else if (b.type === 'pre') {
      const rows = boxTableToRows(b.text);
      out.push(rows ? { type: 'table', rows } : b);
    }
    else out.push(b);
  }
  return out;
};

const parseBlocks = (rawLines) => {
  const lines = rawLines.slice();
  // Drop leading separator-only lines.
  const blocks = [];
  let i = 0;
  let para = [];
  let pendingLabel = '';
  const flushPara = () => {
    if (para.length) {
      blocks.push({ type: 'paragraph', text: clean(para.join(' ')) });
      para = [];
    }
  };
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (isBlank(line) || /^={3,}$/.test(t)) {
      flushPara();
      i++;
      continue;
    }
    if (/^```/.test(t)) {
      flushPara();
      i++;
      const buf = [];
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      const ascii = buf.join('\n').replace(/\n+$/, '');
      if (ascii.trim()) {
        blocks.push({ type: 'diagram', label: pendingLabel || undefined, ascii, graph: parseDiagramGraph(ascii) });
      }
      pendingLabel = '';
      continue;
    }
    if (isDiagramLabel(t)) {
      flushPara();
      pendingLabel = t;
      i++;
      continue;
    }
    if (isHeadingLine(lines, i)) {
      flushPara();
      blocks.push({ type: 'heading', text: t });
      i++;
      if (/^={3,}$/.test((lines[i] || '').trim()) || /^-{3,}$/.test((lines[i] || '').trim())) i++;
      continue;
    }
    if (isTableLine(line)) {
      flushPara();
      const rows = [];
      while (i < lines.length && isTableLine(lines[i])) {
        const cells = lines[i].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => clean(c));
        if (!cells.every((c) => /^[-:= ]*$/.test(c))) rows.push(cells);
        i++;
      }
      if (rows.length) blocks.push({ type: 'table', rows });
      pendingLabel = '';
      continue;
    }
    if (isDiagramLine(line)) {
      flushPara();
      const buf = [];
      const pipeLabel = (l) => /^\s*\|.+\|\s*$/.test(l) && !isTableLine(l);
      while (i < lines.length) {
        const l = lines[i];
        if (isDiagramLine(l) || (buf.length && pipeLabel(l))) {
          buf.push(l);
          i++;
          continue;
        }
        if (isBlank(l)) {
          // Allow short blank gaps inside one pathway when a diagram line follows.
          let j = i;
          while (j < lines.length && isBlank(lines[j]) && j - i < 3) j++;
          if (j < lines.length && (isDiagramLine(lines[j]) || pipeLabel(lines[j]))) {
            buf.push(l);
            i++;
            continue;
          }
          break;
        }
        if (/^\s{2,}\S/.test(l) && !isHeadingLine(lines, i)) {
          buf.push(l);
          i++;
          continue;
        }
        break;
      }
      const ascii = buf.join('\n').replace(/\n+$/, '');
      // Box-drawn tables also match the line patterns; a real flowchart group
      // contains connector arrows. Without them, keep the text as preformatted.
      const looksLikeFlowchart = /^\s*v\s*$/m.test(ascii) || /-->|->|=>/.test(ascii);
      if (!ascii.trim()) {
        // skip empty
      } else if (looksLikeFlowchart) {
        blocks.push({ type: 'diagram', label: pendingLabel || undefined, ascii, graph: parseDiagramGraph(ascii) });
      } else {
        blocks.push({ type: 'pre', text: ascii });
      }
      pendingLabel = '';
      continue;
    }
    if (/^\s*-\s+\S/.test(line) || /^\s*\*\s+\S/.test(line) || /^\s*•\s+\S/.test(line)) {
      flushPara();
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        if (/^\s*-\s+\S/.test(l) || /^\s*\*\s+\S/.test(l) || /^\s*•\s+\S/.test(l)) {
          items.push(clean(l.replace(/^\s*[-*•]\s+/, '')));
          i++;
        } else if (!isBlank(l) && /^\s{2,}\S/.test(l) && items.length && !isHeadingLine(lines, i)) {
          items[items.length - 1] += ' ' + clean(l);
          i++;
        } else break;
      }
      blocks.push({ type: 'bullets', items });
      continue;
    }
    para.push(line);
    i++;
  }
  flushPara();
  return blocks;
};

/* ------------------------------------------------------------------ */

const files = readdirSync(srcDir)
  .filter((f) => /^Module_\d{2}_.*_Clinical_Revision\.txt$/.test(f))
  .sort();

const index = [];
let totalDiagrams = 0;
let goodGraphs = 0;

for (const f of files) {
  const num = f.slice(7, 9);
  const text = readFileSync(join(srcDir, f), 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const titleLine = (lines[0] || '').replace(/^MODULE\s+\d+\s*[—-]\s*/i, '').trim();
  const sourceTag = (lines.find((l) => /^Source tag:/i.test(l)) || '').replace(/^Source tag:\s*/i, '').trim();

  const headingIdx = HEADINGS.map((h) => lines.findIndex((l) => l.trim() === h));
  const sections = HEADINGS.map((h, s) => {
    const start = headingIdx[s] < 0 ? -1 : headingIdx[s] + 1;
    const end = s + 1 < HEADINGS.length ? headingIdx[s + 1] : lines.length;
    const body = start < 0 ? [] : lines.slice(start, s === 0 ? Math.min(end, headingIdx[1]) : end);
    // Section 01 also holds the evidence record before the heading; include
    // the pre-heading block lines that precede section 01's body start by
    // parsing from the line after the separator under "01." only.
    const blocks = start < 0 ? [] : cleanupBlocks(String(s + 1).padStart(2, '0'), parseBlocks(body));
    return {
      num: String(s + 1).padStart(2, '0'),
      title: h.replace(/^\d+\.\s*/, ''),
      heading: h,
      blocks,
    };
  });

  const flowcharts = [];
  for (const sec of sections) {
    for (const b of sec.blocks) {
      if (b.type === 'diagram') {
        totalDiagrams++;
        if (b.graph.nodes.length >= 3 && b.graph.edges.length >= 2) goodGraphs++;
        flowcharts.push({
          label: b.label || `${sec.heading} diagram`,
          section: sec.num,
          ascii: b.ascii,
          graph: b.graph,
        });
      }
    }
  }

  const payload = {
    num,
    title: titleLine,
    sourceTag: sourceTag || undefined,
    status: 'FINALIZED by owner decision 2026-12-25',
    verifiedDate: '2026-12-25',
    sourceFile: f,
    sections,
    flowcharts,
  };
  writeFileSync(join(outDir, `module-${num}.json`), JSON.stringify(payload), 'utf8');
  index.push({
    num,
    title: titleLine,
    sourceFile: f,
    sections: sections.map((s) => ({ num: s.num, title: s.title, blocks: s.blocks.length })),
    flowchartCount: flowcharts.length,
  });
}

writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
console.log(`modules ${files.length}; diagrams ${totalDiagrams}; graphs with >=3 nodes & >=2 edges ${goodGraphs}`);
