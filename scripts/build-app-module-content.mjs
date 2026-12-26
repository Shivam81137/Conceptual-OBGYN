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

// A box border is a standalone +---+ token with exactly two corners. Fork /
// junction rows like +-----+-----+ are connectors, not box tops or bottoms.
const borderRuns = (line) => {
  const runs = [];
  const re = /(^|\s)(\+[-=]+\+)(?=\s|$)/g;
  let m;
  while ((m = re.exec(line)) !== null) {
    const x0 = m.index + m[1].length;
    runs.push({ x0, x1: x0 + m[2].length - 1 });
  }
  return runs;
};

// Wide form used for matching a box bottom, which may contain T-junction
// corners (+-----+-----+) where a branch leaves the box.
const wideBorderRuns = (line) => {
  const runs = [];
  const re = /\+[-=+]+\+/g;
  let m;
  while ((m = re.exec(line)) !== null) {
    runs.push({ x0: m.index, x1: m.index + m[0].length - 1 });
  }
  return runs;
};

// Split a plain ASCII line into left-to-right text segments. Vertical bars,
// arrows and runs of 3+ spaces are column separators, not node text.
const extractSegments = (line) => {
  const segs = [];
  let start = -1;
  const push = (end) => {
    if (start < 0) return;
    const raw = line.slice(start, end).replace(/^[+<>=\-]+|[+<>=\-]+$/g, '').trim();
    if (raw) segs.push({ text: clean(raw), x0: start, x1: end - 1 });
    start = -1;
  };
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === '|' || ch === '\t') {
      push(i);
      i++;
      continue;
    }
    if (ch === ' ' && line[i + 1] === ' ' && line[i + 2] === ' ') {
      push(i);
      while (i < line.length && line[i] === ' ') i++;
      continue;
    }
    if (
      (ch === '-' && (line[i + 1] === '-' || line[i + 1] === '>')) ||
      (ch === '<' && line[i + 1] === '-') ||
      (ch === '=' && (line[i + 1] === '=' || line[i + 1] === '>'))
    ) {
      push(i);
      i++;
      while (i < line.length && /[-=<>]/.test(line[i])) i++;
      continue;
    }
    if (ch !== ' ' && responseStart(start, ch)) start = i;
    i++;
  }
  push(line.length);
  return segs;
};
// Helper kept separate so the scanner above reads clearly.
function responseStart(start, ch) {
  return start < 0 && ch !== '+' && ch !== 'v' && ch !== 'V';
}

const parseDiagramGraph = (ascii) => {
  const lines = ascii.replace(/\r\n/g, '\n').split('\n');
  const nodes = [];
  const usedLines = new Set();

  // Box nodes from +---+ borders. A genuine top border is immediately followed
  // by a content row carrying the same left border; this prevents a box's
  // bottom border from being misread as the top of the next box.
  for (let i = 0; i < lines.length; i++) {
    // Top borders normally have two corners, but some sources draw a T-junction
    // on the top edge (+-----+-----+) where a branch attaches. Accept both; the
    // content-row check below rejects connector fork rows.
    const runs = wideBorderRuns(lines[i]);
    if (!runs.length) continue;
    for (const run of runs) {
      if (nodes.some((n) => n.top === i && n.x0 === run.x0)) continue;
      const next = lines[i + 1] || '';
      if (next[run.x0] !== '|' && next[run.x0 + 1] !== '|') continue;
      let bottom = -1;
      for (let j = i + 1; j < Math.min(lines.length, i + 30); j++) {
        const below = wideBorderRuns(lines[j]);
        if (below.some((b) => b.x0 <= run.x1 && b.x1 >= run.x0)) {
          bottom = j;
          break;
        }
      }
      if (bottom < 0 || bottom === i + 1) continue;
      // Every interior row must carry the box's left side border; otherwise a
      // wide fork connector bar was mistaken for a box top.
      const rowsValid = lines
        .slice(i + 1, bottom)
        .every((l) => !l.trim() || l[run.x0] === '|' || l[run.x0 + 1] === '|');
      if (!rowsValid) continue;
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

  const boxLines = new Set(usedLines);
  const bracketLines = new Set();

  // Bracket nodes: [Some label] (possibly multi-line and side-by-side). Each
  // opening bracket is bounded by the next opening bracket on the same line so
  // two adjacent columns are not merged into one node.
  for (let i = 0; i < lines.length; i++) {
    if (boxLines.has(i)) continue;
    const line = lines[i];
    const openCols = [...line].map((c, k) => (c === '[' ? k : -1)).filter((k) => k >= 0);
    for (const x0 of openCols) {
      const nextOpen = openCols.find((c) => c > x0);
      const bound = nextOpen ?? Infinity;
      let endLine = -1;
      let closeCol = -1;
      for (let k = i; k < Math.min(lines.length, i + 8) && endLine < 0; k++) {
        const l = lines[k] || '';
        // A left column's closing bracket may sit in the same column as the
        // neighbouring right column's opening bracket on a later line.
        const maxCol =
          k === i
            ? Math.min(l.length, bound === Infinity ? l.length : bound)
            : Math.min(l.length, bound === Infinity ? l.length : bound + 1);
        for (let c = x0 + 1; c < maxCol; c++) {
          if (l[c] === ']') {
            endLine = k;
            closeCol = c;
            break;
          }
        }
      }
      if (endLine < 0) continue;
      const parts = [];
      for (let k = i; k <= endLine; k++) {
        const l = lines[k] || '';
        const right =
          k === endLine ? closeCol : Math.min(l.length, bound === Infinity ? l.length : bound);
        let seg = l.slice(x0 + 1, right);
        seg = seg.replace(/^\s*\|\s?/, '').trim();
        if (seg) parts.push(seg);
      }
      // Some source pathways place a bracket's bullet list after its closing
      // bracket. Absorb an immediately following indented bullet run into the
      // same node so the list is not fragmented into stray nodes.
      let cursor = endLine + 1;
      if (/^\s{2,}-\s+\S/.test(lines[cursor] || '')) {
        while (cursor < lines.length) {
          const l = lines[cursor];
          const lt = l.trim();
          if (!lt) break;
          if (/^[|+vV\-=\s]+$/.test(lt)) break;
          if (/^\s{2,}(?:-\s|\s)\S/.test(l)) {
            parts.push(lt.replace(/\s*\]\s*$/, ''));
            endLine = cursor;
            cursor++;
            continue;
          }
          break;
        }
      }
      for (let p = 0; p < parts.length; p++) parts[p] = parts[p].replace(/\s*\]\s*$/, '');
      const text = clean(parts.join(' '));
      if (!text) continue;
      const x1 = endLine === i ? closeCol : Math.max(x0 + 1, bound === Infinity ? x0 + text.length : bound);
      nodes.push({
        id: `n${nodes.length}`,
        text,
        x0,
        x1,
        cx: (x0 + x1) / 2,
        top: i,
        bottom: endLine,
        kind: 'bracket',
      });
      for (let k = i; k <= endLine; k++) {
        bracketLines.add(k);
        usedLines.add(k);
      }
    }
  }

  // Plain-text nodes: group aligned wrapped lines into one node per column,
  // keeping side-by-side columns separate.
  const groups = [];
  let open = [];
  const structuralOnly = (raw) => {
    const t = raw.trim();
    if (!t) return true;
    if (/^[|vV+\-=<>=\s]+$/.test(t)) return true;
    if (/^[|vV\s|]*(?:YES|NO)(?:[\s|]*(?:YES|NO))*[\s|]*$/i.test(t)) return true;
    if (/^-+>$/.test(t)) return true;
    return false;
  };
  for (let i = 0; i < lines.length; i++) {
    if (usedLines.has(i) || !lines[i].trim() || structuralOnly(lines[i]) || wideBorderRuns(lines[i]).length) {
      open = [];
      continue;
    }
    const segs = extractSegments(lines[i]).filter((seg) => !structuralOnly(seg.text));
    if (!segs.length) {
      open = [];
      continue;
    }
    const active = [];
    for (const seg of segs) {
      const width = Math.max(1, seg.x1 - seg.x0 + 1);
      let target = null;
      for (const n of open) {
        if (n.bottom < i - 2) continue;
        const overlap = Math.min(seg.x1, n.x1) - Math.max(seg.x0, n.x0) + 1;
        if (overlap > Math.min(width, n.x1 - n.x0 + 1) * 0.35) {
          target = n;
          break;
        }
      }
      if (!target) {
        target = { texts: [], x0: seg.x0, x1: seg.x1, top: i, bottom: i };
        groups.push(target);
      }
      target.texts.push(seg.text);
      target.x0 = Math.min(target.x0, seg.x0);
      target.x1 = Math.max(target.x1, seg.x1);
      target.bottom = i;
      active.push(target);
    }
    open = active;
  }
  for (const g of groups) {
    nodes.push({
      id: `n${nodes.length}`,
      text: clean(g.texts.join(' ')),
      x0: g.x0,
      x1: g.x1,
      cx: (g.x0 + g.x1) / 2,
      top: g.top,
      bottom: g.bottom,
      kind: 'text',
    });
  }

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
  const cleaned = kept.map((n) => ({
    ...n,
    text: clean(
      n.text
        .replace(/\b(?:v|V)\s+(?=[A-Z])/g, '')
        .replace(/\s*-{1,2}>{1,2}\s*/g, ' → ')
        .replace(/\s*\]\s*$/, '')
        .replace(/\s+[vV]$/, '')
        .replace(/\s+/g, ' '),
    ),
  }));
  kept.length = 0;
  kept.push(...cleaned);

  // Edges from vertical connectors below each node.
  const edges = [];
  const seenEdge = new Map();
  const addEdge = (from, to, label) => {
    if (!from || !to || from.id === to.id) return;
    const key = `${from.id}->${to.id}`;
    const normalized = label ? label.toUpperCase() : undefined;
    // A pair of nodes is connected by at most one edge; connector scans can
    // encounter the same pair from two nearby columns. Keep the first label
    // (or upgrade an unlabelled edge when a later scan finds YES/NO).
    if (seenEdge.has(key)) {
      const existing = seenEdge.get(key);
      if (!existing.label && normalized) {
        existing.label = normalized;
      }
      return;
    }
    const edge = { from: from.id, to: to.id, ...(normalized ? { label: normalized } : {}) };
    seenEdge.set(key, edge);
    edges.push(edge);
  };
  const labelNear = (fromLine, toLine, col) => {
    let best;
    let bestDistance = Infinity;
    for (let j = fromLine; j <= toLine; j++) {
      const line = lines[j] || '';
      const start = Math.max(0, col - 18);
      const seg = line.slice(start, col + 19);
      const re = /\b(YES|NO)\b/gi;
      let m;
      while ((m = re.exec(seg))) {
        const tokenCenter = start + m.index + m[0].length / 2;
        const distance = Math.abs(tokenCenter - col);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = m[1].toUpperCase();
        }
      }
    }
    return bestDistance <= 18 ? best : undefined;
  };
  for (const a of kept) {
    // Follow each outgoing connector column downward, row by row. Branches can
    // have different depths, so a column ends only when it reaches a node top
    // that covers it (or its pipe stops) — other branches may start earlier.
    const active = new Set();
    if (a.kind === 'box') {
      const border = lines[a.bottom] || '';
      for (let c = a.x0 + 1; c < a.x1 && c < border.length; c++) {
        if (border[c] === '+') active.add(c);
      }
    }
    if (!active.size) {
      // Seed from the node's stem just below its text / box.
      for (let j = a.bottom + 1; j <= Math.min(lines.length - 1, a.bottom + 3); j++) {
        const line = lines[j] || '';
        for (let c = Math.max(0, a.x0 - 1); c <= Math.min(line.length - 1, a.x1 + 1); c++) {
          if (/[-+|vV]/.test(line[c])) active.add(c);
        }
        if (active.size) break;
      }
    }
    const maxJ = Math.min(lines.length - 1, a.bottom + 40);
    for (let j = a.bottom + 1; j <= maxJ && active.size; j++) {
      const line = lines[j] || '';
      // Standalone YES / NO label rows have no pipes of their own; carry the
      // branch columns straight through to the pipe / arrow row below.
      if (/^\s*(?:YES|NO)(?:\s+(?:YES|NO))*\s*$/i.test(line)) continue;
      // Reaching another node's top row completes any connector columns that
      // land inside that node's horizontal span.
      const tops = kept.filter((b) => b !== a && b.top === j);
      if (tops.length) {
        const done = new Set();
        for (const c of [...active]) {
          const hit = tops.find((b) => c >= b.x0 - 3 && c <= b.x1 + 3);
          if (hit) {
            addEdge(a, hit, labelNear(a.bottom + 1, hit.top - 1, c));
            done.add(c);
          }
        }
        for (const c of done) active.delete(c);
        if (!active.size) break;
      }
      // Carry active columns through pipe / arrow / fork-bar glyphs. Allow a
      // ±2 nudge to pipes and plus junctions (hand-drawn borders drift), but
      // never snap onto letters in prose rows.
      const next = new Set();
      const barSeeds = new Set();
      for (const c of [...active]) {
        const exact = line[c];
        if (exact === '|' || exact === '+' || exact === 'v' || exact === 'V') {
          next.add(c);
          if (exact === '+' || exact === '-') barSeeds.add(c);
          continue;
        }
        let best = -1;
        let bd = Infinity;
        for (let k = Math.max(0, c - 2); k <= Math.min(line.length - 1, c + 2); k++) {
          if (line[k] === '|' || line[k] === '+') {
            const d = Math.abs(k - c);
            if (d < bd) {
              bd = d;
              best = k;
            }
          }
        }
        if (best >= 0) {
          next.add(best);
          if (line[best] === '+') barSeeds.add(best);
        }
      }
      active.clear();
      for (const c of next) active.add(c);
      // Expand across a horizontal fork bar only when it touches an active
      // column; the bar's '+' junctions become the new branch columns.
      const expanded = new Set();
      for (const c of [...barSeeds]) {
        if (c >= line.length || !/[-+]/.test(line[c])) continue;
        let l = c;
        let r = c;
        while (l - 1 >= 0 && /[-+]/.test(line[l - 1])) l--;
        while (r + 1 < line.length && /[-+]/.test(line[r + 1])) r++;
        if (r > l && line.slice(l, r + 1).includes('-')) {
          for (let k = l; k <= r; k++) {
            if (/[+|vV]/.test(line[k])) expanded.add(k);
          }
        }
      }
      for (const c of expanded) active.add(c);
      // A fork row can also be centred under a stem column that lands on '-'.
      if (!active.size && line.includes('-')) {
        for (let c = Math.max(0, a.x0 - 1); c <= Math.min(line.length - 1, a.x1 + 1); c++) {
          if (line[c] === '-' || line[c] === '+') {
            let l = c;
            let r = c;
            while (l - 1 >= 0 && /[-+]/.test(line[l - 1])) l--;
            while (r + 1 < line.length && /[-+]/.test(line[r + 1])) r++;
            if (r > l && line.slice(l, r + 1).includes('-')) {
              for (let k = l; k <= r; k++) {
                if (/[+|vV]/.test(line[k])) active.add(k);
              }
            }
            break;
          }
        }
      }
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
    n.order = n.top;
    delete n.top;
    delete n.bottom;
    delete n.x0;
    delete n.x1;
    delete n.lastLine;
    delete n.texts;
    delete n.closed;
    delete n.__pending;
  }
  const unbalancedBrackets = kept.some((n) => {
    const open = (n.text.match(/\[/g) || []).length;
    const close = (n.text.match(/\]/g) || []).length;
    return open !== close;
  });
  const quality =
    kept.some(
      (n) =>
        /YES\s+NO\s+v/i.test(n.text) ||
        /(^|\s)v\s+(YES|NO)\b/i.test(n.text) ||
        /\|/.test(n.text),
    ) || unbalancedBrackets
      ? 'poor'
      : 'ok';
  return { nodes: kept, edges, quality };
};

/* ------------------------------------------------------------------ */
/* Section block parsing                                              */
/* ------------------------------------------------------------------ */

const isDiagramLabel = (t) =>
  /^\[(?:DIAGRAM|FLOWCHART|PATHWAY|ALGORITHM|FIGURE|CHART|CASCADE|TIMELINE|MATRIX|LADDER)\b[^\]]*\]/i.test(t) ||
  /^(?:DIAGRAM|FLOWCHART|PATHWAY|ALGORITHM|FIGURE|CHART|CASCADE|TIMELINE|MATRIX|LADDER)\s*(?::|\d+[A-Za-z]?(?:[-.][0-9A-Za-z]+)*[.:\-]|\s+[A-Z]\s*[:.\-])/i.test(t);

const isMdRow = (l) => /^\s*\|.*\|\s*$/.test(l || '');
const isMdSeparator = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(l || '');
const isDiagramLine = (l) => {
  if (!l.trim()) return false;
  // Box borders and connector/junction rows, including side-by-side boxes.
  if (/^[\s+|\-=vV<>]+$/.test(l) && /[+|]/.test(l)) return true;
  if (/^\s*v(\s+v)*\s*$/.test(l)) return true;
  if (isMdRow(l)) return true;
  return false;
};
const isHeadingLine = (lines, i) => {
  const t = lines[i] ? lines[i].trim() : '';
  if (!t || t.length > 110) return false;
  // ASCII diagram rows (box borders, branches, YES/NO labels) are never headings.
  if (/[|]/.test(t) || /^[\s+<>=\-]+$/.test(t) || /(?:-->|->|=>)/.test(t)) return false;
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

const TAG_RE = /\[(?:SOURCE NOTE|CLINICAL EXPLANATION|CURRENT GUIDELINE|RESEARCH EVIDENCE|RED FLAG|CAUTION|FIRST-LINE|HIGH-YIELD)(?:\s*\/[^\]]*)?\]\s*/g;
const stripTags = (s) => s.replace(TAG_RE, '').replace(/\s{2,}/g, ' ').trim();

/** Professional-cleanup pass for the APP view (the TXT corpus stays untouched):
 *  - strip bracket editorial tags ([SOURCE NOTE], [CLINICAL EXPLANATION], ...)
 *  - drop Section 01 evidence-record / verified-synthesis meta blocks
 *  - drop flashcard/MCQ blocks from Section 10 (they live in the Flashcards tab)
 *  - drop "Pending verification:" meta paragraphs                     */
const isBoxRowLine = (line, edges, ncols) => {
  if (!/^\s*\|.*\|\s*$/.test(line)) return false;
  const pipes = [...line].map((c, k) => (c === '|' ? k : -1)).filter((k) => k >= 0);
  // Column rules were wrapped loosely in the source, so cell text may push
  // the trailing | far to the right; the pipe count is the reliable signal
  // that this is a table row rather than side-by-side flowchart boxes.
  if (pipes.length !== ncols + 1 && pipes.length !== ncols) return false;
  if (Math.abs(pipes[0] - edges[0]) > 6) return false;
  return true;
};

const boxTableToRows = (text) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const separator = /^\s*\+[-=+]+\+?\s*$/;
  const plusAt = (l) => [...l].map((c, i) => (c === '+' ? i : -1)).filter((i) => i >= 0);
  const splitCells = (line, ncols) => {
    const parts = line.split('|');
    if (parts.length && !parts[0].trim()) parts.shift();
    if (parts.length && !parts[parts.length - 1].trim()) parts.pop();
    const cells = parts.map((s) => s.replace(/\s+/g, ' ').trim());
    if (cells.length > ncols) {
      const head = cells.slice(0, ncols - 1);
      head.push(cells.slice(ncols - 1).filter(Boolean).join(' '));
      return head;
    }
    while (cells.length < ncols) cells.push('');
    return cells;
  };
  // Collect a contiguous ASCII box table starting at the top border.
  // A row must carry at least one pipe per column; anything else ends the block.
  const collect = (start) => {
    if (!separator.test(lines[start] || '')) return null;
    const edges = plusAt(lines[start]);
    const ncols = edges.length - 1;
    if (ncols < 2) return null;
    const grid = edges.join(',');
    let j = start + 1;
    const block = [];
    while (j < lines.length && lines[j].trim()) {
      const l = lines[j];
      if (separator.test(l)) {
        if (plusAt(l).join(',') !== grid) break;
        block.push(l);
        j++;
        continue;
      }
      if (!isBoxRowLine(l, edges, ncols)) break;
      block.push(l);
      j++;
    }
    const sepCount = block.filter((l) => separator.test(l)).length;
    const rowLines = block.filter((l) => !separator.test(l));
    if (sepCount < 1 || rowLines.length < 2) return null;
    return { ncols, block, end: j, text: lines.slice(start, j).join('\n') };
  };

  const tables = [];
  for (let i = 0; i < lines.length; i++) {
    const found = collect(i);
    if (!found) continue;
    const { ncols, block, end } = found;
    const segments = [];
    let cur = [];
    for (const l of block) {
      if (separator.test(l)) {
        if (cur.length) {
          segments.push(cur);
          cur = [];
        }
      } else cur.push(l);
    }
    if (cur.length) segments.push(cur);
    if (!segments.length) {
      i = end - 1;
      continue;
    }
    const mergeCells = (seg) => {
      const row = Array(ncols).fill('');
      for (const l of seg) {
        const cells = splitCells(l, ncols);
        for (let c = 0; c < ncols; c++) {
          if (cells[c]) row[c] = row[c] ? `${row[c]} ${cells[c]}` : cells[c];
        }
      }
      return row;
    };
    const rows = [];
    const header = mergeCells(segments[0]);
    if (header.some(Boolean)) rows.push(header);
    for (let si = 1; si < segments.length; si++) {
      const seg = segments[si];
      if (!seg.length) continue;
      if (segments.length > 2) {
        // Borders separate logical rows; merge wrapped physical lines.
        // Exception: a tall segment whose every physical line opens with a
        // non-empty first cell is several independent rows sharing a group.
        const cellsList = seg.map((l) => splitCells(l, ncols));
        const allLabeled = cellsList.every((cells) => cells[0]);
        if (seg.length >= 3 && allLabeled) {
          for (const cells of cellsList) rows.push(cells);
        } else {
          rows.push(mergeCells(seg));
        }
      } else {
        // No borders between data rows: split physical lines into logical rows
        // and merge wrapped continuation fragments into the preceding row.
        let group = null;
        for (const l of seg) {
          const cells = splitCells(l, ncols);
          const firstIdx = cells.findIndex((x) => x);
          const first = firstIdx >= 0 ? cells[firstIdx] : '';
          if (!first) continue;
          const isContinuation =
            group && (firstIdx > 0 || /^[a-z(\[{;,)\]}./\\-]/.test(first));
          if (isContinuation) {
            for (let c = 0; c < ncols; c++) {
              if (cells[c]) group[c] = group[c] ? `${group[c]} ${cells[c]}` : cells[c];
            }
          } else {
            group = cells.slice();
            rows.push(group);
          }
        }
      }
    }
    if (rows.length >= 2) tables.push({ rows });
    i = end - 1;
  }
  return tables;
};

const collectBoxTableBlock = (lines, i) => {
  const separator = /^\s*\+[-=+]+\+?\s*$/;
  const plusAt = (l) => [...l].map((c, k) => (c === '+' ? k : -1)).filter((k) => k >= 0);
  if (!separator.test(lines[i] || '')) return null;
  const edges = plusAt(lines[i]);
  const ncols = edges.length - 1;
  if (ncols < 2) return null;
  const grid = edges.join(',');
  let j = i + 1;
  const block = [];
  while (j < lines.length && lines[j].trim()) {
    const l = lines[j];
    if (separator.test(l)) {
      if (plusAt(l).join(',') !== grid) break;
      block.push(l);
      j++;
      continue;
    }
    if (!isBoxRowLine(l, edges, ncols)) break;
    block.push(l);
    j++;
  }
  const sepCount = block.filter((l) => separator.test(l)).length;
  const rowLines = block.filter((l) => !separator.test(l));
  if (sepCount < 1 || rowLines.length < 2) return null;
  return { end: j, text: lines.slice(i, j).join('\n') };
};

/** Remove pure ASCII border/connector rows from non-table pre blocks, and drop
 *  border-only pre fragments entirely (no clinical content). */
const cleanPre = (b) => {
  const kept = b.text
    .split('\n')
    .filter((l) => !/^\s*\+[-=+]+\+?\s*$/.test(l) && !/^\s*[|v\s]+\s*$/.test(l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return kept.length ? { ...b, text: kept } : null;
};

const isFlashcardOrMcqHeading = (heading) => {
  const h = heading
    .replace(/^\d+(?:\.\d+)*\.?\s*/, '')
    .replace(/^[A-Z]\.\s*/, '')
    .trim();
  return /^(?:Rapid-recall flashcards|Extended rapid-recall flashcards|Source flashcards|Rapid-recall MCQs|Clinical vignette MCQs|Extended clinical MCQs|MCQs?\b)/i.test(h);
};

const cleanupBlocks = (secNum, blocks) => {
  let dropRest = false;
  let pendingHeading = null;
  const out = [];
  for (const b of blocks) {
    const headText = b.type === 'heading' ? b.text : '';
    if (
      secNum === '01' &&
      /^(Evidence verification record|Verified evidence synthesis)/i.test(headText)
    ) {
      dropRest = true;
    }
    if (secNum === '10' && b.type === 'heading' && isFlashcardOrMcqHeading(b.text)) {
      dropRest = true;
      pendingHeading = null;
    }
    if (dropRest) {
      // Flashcard/MCQ runs can be followed by another genuine subsection
      // (e.g. a rapid-revision table). Keep real table/diagram content and
      // the non-quiz heading that introduces it; drop the quiz text itself.
      if (secNum === '10' && b.type === 'heading' && !isFlashcardOrMcqHeading(b.text)) {
        pendingHeading = b;
        continue;
      }
      if (secNum === '10' && (b.type === 'table' || b.type === 'diagram')) {
        dropRest = false;
      } else if (secNum === '10' && b.type === 'pre') {
        const tables = boxTableToRows(b.text);
        if (tables.length) {
          dropRest = false;
          if (pendingHeading) {
            out.push({ ...pendingHeading, text: stripTags(pendingHeading.text) });
            pendingHeading = null;
          }
          for (const t of tables) out.push({ type: 'table', rows: t.rows });
          continue;
        }
        continue;
      } else {
        continue;
      }
      if (pendingHeading) {
        out.push({ ...pendingHeading, text: stripTags(pendingHeading.text) });
        pendingHeading = null;
      }
    }
    if (b.type === 'heading' && /^[\|\s]*(YES|NO)[\|\s]*(YES|NO)?[\|\s]*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^Pending verification:/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^[\|\s]*(YES|NO)[\|\s]*(YES|NO)?[\|\s]*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^v(\s+v)*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^(?:Q\d+\.|MCQ\s*\d+\.)/.test(b.text) && secNum === '10') continue;
    if (b.type === 'paragraph') {
      const alert = detectAlert(b.text);
      if (alert) out.push(alert);
      else out.push({ ...b, text: stripTags(b.text) });
    } else if (b.type === 'bullets') out.push({ ...b, items: b.items.map(stripTags) });
    else if (b.type === 'numbered') out.push({ ...b, items: b.items.map(stripTags) });
    else if (b.type === 'subheading') out.push({ ...b, text: stripTags(b.text) });
    else if (b.type === 'heading') out.push({ ...b, text: stripTags(b.text) });
    else if (b.type === 'table') out.push({ ...b, rows: b.rows.map(r => r.map(stripTags)) });
    else if (b.type === 'pre') {
      const tables = boxTableToRows(b.text);
      if (tables && tables.length) {
        for (const t of tables) out.push({ type: 'table', rows: t.rows });
      } else {
        const cleaned = cleanPre(b);
        if (cleaned) out.push(cleaned);
      }
    }
    else out.push(b);
  }
  return out;
};

/** Detect clinical alert tags in a paragraph and convert to an alert block.
 * Recognises [RED FLAG], [CAUTION], [HIGH-YIELD] and [INFO] tag prefixes. */
const detectAlert = (text) => {
  const m = text.match(/^\s*\[(RED FLAG|CAUTION|HIGH-YIELD|INFO)\]\s*(.*)$/s);
  if (!m) return null;
  const [, tag, body] = m;
  const kind = { 'RED FLAG': 'red-flag', CAUTION: 'caution', 'HIGH-YIELD': 'high-yield', INFO: 'info' }[tag];
  const title = kind === 'red-flag' ? 'Red flag'
    : kind === 'caution' ? 'Caution'
    : kind === 'high-yield' ? 'High-yield'
    : 'Information';
  return { type: 'alert', kind, title, text: body.trim() || stripTags(text) };
};

const parseBlocks = (rawLines) => {
  // Drop leading separator-only lines.
  const lines = rawLines;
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
        const boxTables = boxTableToRows(ascii);
        if (boxTables.length) {
          for (const t of boxTables) blocks.push({ type: 'table', rows: t.rows });
        } else {
          blocks.push({ type: 'diagram', label: pendingLabel || undefined, ascii, graph: parseDiagramGraph(ascii) });
        }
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
    const isBoxTop = /^\s*\+[-=+]+\+?\s*$/.test(line);
    if (
      pendingLabel &&
      !isBoxTop &&
      (/^\s{2,}\S/.test(line) || isDiagramLine(line) || /-->|->|=>/.test(line))
    ) {
      flushPara();
      const buf = [];
      let j = i;
      while (j < lines.length) {
        const l = lines[j];
        const lt = l.trim();
        if (!lt) {
          let k = j + 1;
          while (k < lines.length && !lines[k].trim() && k - j < 3) k++;
          const nextLooksDiagram =
            k < lines.length &&
            (/^\s{2,}\S/.test(lines[k]) || isDiagramLine(lines[k])) &&
            !/^={3,}$/.test(lines[k].trim());
          if (nextLooksDiagram) {
            buf.push(l);
            j++;
            continue;
          }
          break;
        }
        if (/^\s{2,}\S/.test(l) || isDiagramLine(l) || /-->|->|=>/.test(l)) {
          if (
            buf.length &&
            /^\s{2,}\S/.test(l) &&
            /^(?:\d+\.\d+\s|\d+\.\s+[A-Z]|[A-Z]\.\s+[A-Z])/.test(lt)
          ) {
            break;
          }
          buf.push(l);
          j++;
          continue;
        }
        break;
      }
      const ascii = buf.join('\n').replace(/\n+$/, '');
      if (ascii.trim()) {
        blocks.push({
          type: 'diagram',
          label: pendingLabel,
          ascii,
          graph: parseDiagramGraph(ascii),
        });
      }
      pendingLabel = '';
      i = j;
      continue;
    }
    if (isHeadingLine(lines, i)) {
      flushPara();
      blocks.push({ type: 'heading', text: t });
      i++;
      if (/^={3,}$/.test((lines[i] || '').trim()) || /^-{3,}$/.test((lines[i] || '').trim())) i++;
      continue;
    }
    const boxBlock = collectBoxTableBlock(lines, i);
    if (boxBlock) {
      flushPara();
      blocks.push({ type: 'pre', text: boxBlock.text });
      i = boxBlock.end;
      pendingLabel = '';
      continue;
    }
    if (isMdRow(line) && isMdSeparator(lines[i + 1])) {
      flushPara();
      const cellsOf = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => clean(c));
      const rows = [cellsOf(line)];
      i += 2;
      while (i < lines.length && isMdRow(lines[i]) && !isMdSeparator(lines[i])) {
        rows.push(cellsOf(lines[i]));
        i++;
      }
      if (rows.length) blocks.push({ type: 'table', rows });
      pendingLabel = '';
      continue;
    }
    if (isDiagramLine(line)) {
      flushPara();
      const buf = [];
      const pipeLabel = (l) => /^\s*\|.+\|\s*$/.test(l);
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
      // contains connector arrows. Without them, keep as preformatted text.
      const looksLikeFlowchart = /^\s*v\s*$/m.test(ascii) || /-->|->|=>/.test(ascii);
      if (!ascii.trim()) {
        // skip empty
      } else if (looksLikeFlowchart) {
        blocks.push({ type: 'diagram', label: pendingLabel || undefined, ascii, graph: parseDiagramGraph(ascii) });
      } else {
        // Split a long box-drawn pre block into separate pre blocks at blank
        // lines so each table grid is parsed independently.
        for (const chunk of ascii.split(/\n\s*\n/)) {
          if (chunk.trim()) blocks.push({ type: 'pre', text: chunk });
        }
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
    // Numbered list detection: lines starting with "1. ", "2. ", etc.
    if (/^\s*\d+\.\s+\S/.test(line)) {
      flushPara();
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const trimmed = l.trim();
        if (/^\s*\d+\.\s+\S/.test(trimmed)) {
          items.push(clean(trimmed.replace(/^\s*\d+\.\s+/, '')));
          i++;
        } else if (!isBlank(l) && /^\s{2,}\S/.test(l) && items.length && !isHeadingLine(lines, i)) {
          items[items.length - 1] += ' ' + clean(trimmed);
          i++;
        } else break;
      }
      blocks.push({ type: 'numbered', items });
      continue;
    }
    para.push(line);
    i++;
  }
  flushPara();
  return blocks;
};

/* ------------------------------------------------------------------ */
/* Section 11: grouped clinical flowcharts                            */
/* ------------------------------------------------------------------ */

// Section 11 contains one ASCII flowchart per label (Flowchart/Pathway/Chart)
// or, in a few modules, per 11.x subsection heading. Grouping all lines from a
// label to the next keeps each flowchart whole instead of fragmenting it into
// multiple tiny graphs and orphaned preformatted scraps.
const isSec11Label = (line) => {
  if (!line || /^\s/.test(line)) return false;
  const t = line.trim();
  if (!t || t.length > 160) return false;
  if (/^\[FLOWCHART\b/i.test(t)) return true;
  if (/^(?:Flowchart|Pathway|Chart|Algorithm)\s+(?:\d+[A-Za-z]?(?:-\d+)?|[A-Z])\b/i.test(t)) return true;
  if (/^(?:PATHWAY|CHART|ALGORITHM|FLOWCHART)\b/i.test(t)) return true;
  if (/^11\.\d+\s+[A-Z]/.test(t)) return true;
  return false;
};

const looksLikeDiagramChunk = (chunk) => {
  const lines = chunk.map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return false;
  const txt = lines.join('\n');
  if (/\+[-=+]+\+/.test(txt)) return true;
  if (lines.some((l) => /^[|+vV\s]+$/.test(l) && /[|+vV]/.test(l))) return true;
  if (lines.some((l) => /^\|.*\|$/.test(l) && (l.match(/\|/g) || []).length >= 2)) return true;
  if (lines.some((l) => /^\[.+\]$/.test(l)) && lines.length >= 2) return true;
  return false;
};

const parseSection11Segment = (label, bodyLines) => {
  const out = [];
  // Remove fences and standalone editorial-tag lines; keep diagram and prose chunks.
  const cleaned = [];
  for (const l of bodyLines) {
    const t = l.trim();
    if (/^```/.test(t)) continue;
    if (stripTags(t) === '' && /^\[[^\]]+\]$/.test(t)) continue;
    cleaned.push(l);
  }
  const chunks = [];
  let cur = [];
  for (const l of cleaned) {
    if (!l.trim()) {
      if (cur.length) {
        chunks.push(cur);
        cur = [];
      }
    } else cur.push(l);
  }
  if (cur.length) chunks.push(cur);
  if (!chunks.length) return out;

  let ascii = null;
  let pendingSublabel = '';
  let lastProse = '';
  const flushDiagram = () => {
    if (!ascii || !ascii.trim()) {
      ascii = null;
      return;
    }
    const text = ascii.replace(/\n+$/, '');
    const title = pendingSublabel ? `${label} — ${pendingSublabel}` : label;
    out.push({ type: 'diagram', label: title, ascii: text, graph: parseDiagramGraph(text) });
    ascii = null;
    pendingSublabel = '';
  };
  for (const chunk of chunks) {
    if (looksLikeDiagramChunk(chunk)) {
      ascii = ascii ? `${ascii}\n\n${chunk.join('\n')}` : chunk.join('\n');
      lastProse = '';
      continue;
    }
    flushDiagram();
    const prose = chunk.map((l) => stripTags(l)).join('\n').trim();
    if (!prose) continue;
    const plain = prose.replace(/\s+/g, ' ').trim();
    if (/^[A-Z]\.\s+\S/.test(plain) && plain.length <= 90 && !/[.!?]$/.test(plain)) {
      pendingSublabel = plain;
    }
    lastProse = plain;
    // Parse prose notes/bullets with the normal block parser.
    out.push(...cleanupBlocks('11', parseBlocks(chunk)));
  }
  flushDiagram();
  void lastProse;
  return out;
};

const parseSection11 = (rawLines) => {
  const labels = [];
  let inFence = false;
  for (let i = 0; i < rawLines.length; i++) {
    const t = rawLines[i].trim();
    if (/^```/.test(t)) {
      inFence = !inFence;
      continue;
    }
    if (!inFence && isSec11Label(rawLines[i])) labels.push(i);
  }
  if (!labels.length) return cleanupBlocks('11', parseBlocks(rawLines));
  const blocks = [];
  const preamble = rawLines.slice(0, labels[0]);
  if (preamble.some((l) => l.trim() && !/^\s*```/.test(l))) {
    blocks.push(...cleanupBlocks('11', parseBlocks(preamble)));
  }
  for (let k = 0; k < labels.length; k++) {
    const start = labels[k];
    const end = k + 1 < labels.length ? labels[k + 1] : rawLines.length;
    const label = stripTags(rawLines[start].trim());
    blocks.push(...parseSection11Segment(label, rawLines.slice(start + 1, end)));
  }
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
    const secNum = String(s + 1).padStart(2, '0');
    const rawBlocks = start < 0 ? [] : secNum === '11' ? parseSection11(body) : parseBlocks(body);
    const blocks = start < 0 ? [] : cleanupBlocks(secNum, rawBlocks);
    return {
      num: String(s + 1).padStart(2, '0'),
      title: h.replace(/^\d+\.\s*/, ''),
      heading: h,
      blocks,
    };
  });

  // Diagram/flowchart material is removed from the student-facing app
  // (owner removal task, 2026-12-26). Definitions are preserved in the
  // non-rendered archive/diagram-definitions-backup.json. Drop every diagram
  // block; move genuine Section 11 text into Section 10 (Management) and
  // remove the now-empty Section 11 container.
  const isDiagramMetaBlock = (b) => {
    const t = String(b.text || '').trim();
    return (
      /^\[SOURCE NOTE logic\]$/i.test(t) ||
      /^The flowcharts below\b/i.test(t) ||
      /^The flowcharts reflect\b/i.test(t) ||
      /^The flowcharts deliberately\b/i.test(t) ||
      /^Flowcharts are guides\b/i.test(t) ||
      /^The following ASCII pathways\b/i.test(t)
    );
  };
  for (const sec of sections) {
    sec.blocks = sec.blocks.filter((b) => b.type !== 'diagram');
  }
  const sec11Idx = sections.findIndex((s) => s.num === '11');
  if (sec11Idx >= 0) {
    const genuine = sections[sec11Idx].blocks.filter((b) => !isDiagramMetaBlock(b));
    while (genuine.length && genuine[genuine.length - 1].type === 'heading') genuine.pop();
    const sec10 = sections.find((s) => s.num === '10');
    if (sec10 && genuine.length) sec10.blocks.push(...genuine);
    sections.splice(sec11Idx, 1);
  }

  const flowcharts = [];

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
