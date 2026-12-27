// Parses the finalized 11-section TXT library in FINAL_MODULES/ into structured
// JSON bundled directly into the app (client/src/data/final-modules/module-NN.json).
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
const outDir = join(root, 'client', 'src', 'data', 'final-modules');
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
  const raw = lines[i] || '';
  // Indented lines are wrapped continuations of bullets/paragraphs, never
  // document headings (e.g. a wrapped "0.5 mg/kg ..." dose line).
  if (/^\s/.test(raw)) return false;
  const t = raw.trim();
  if (!t || t.length > 110) return false;
  // ASCII diagram rows (box borders, branches, YES/NO labels) are never headings.
  if (/[|]/.test(t) || /^[\s+<>=\-]+$/.test(t) || /(?:-->|->|=>)/.test(t)) return false;
  const next = (lines[i + 1] || '').trim();
  if (/^={3,}$/.test(next) || /^-{3,}$/.test(next)) return true;
  if (/^\d+\.\d+\s+\S/.test(t)) return true;
  if (/^\d+\.\d+\.\d+\s+\S/.test(t)) return true;
  if (/^[A-Z]\.\s+\S/.test(t) && !/^[A-Z]\.\s+(?:\d|a|an|the)\b/i.test(t)) return true;
  if (/^Table\s+[0-9A-Z]+[:.]/i.test(t)) return true;
  if (/^(Evidence verification record|Visual and clinical label key|Verified sources|Unverified or pending items|Verified evidence synthesis|Additional rapid-recall|Extended rapid-recall|Extended clinical MCQs)/i.test(t)) return true;
  const letters = t.match(/[A-Za-z]/g);
  if (letters && letters.length >= 4 && t === t.toUpperCase() && !/[.!?]$/.test(t) && !t.startsWith('-')) return true;
  return false;
};

// Editorial tags appear in many shapes in the corpus: [SOURCE NOTE],
// [SOURCE NOTE / CLINICAL EXPLANATION], [SOURCE NOTE; ...], [UPDATE / CORRECTION],
// [CLINICAL EXPLANATION - ...], etc. Strip the whole bracketed tag anywhere in
// the text (not only at the start) so no provenance labels reach students.
const TAG_RE = /\[(?:SOURCE NOTE|CLINICAL EXPLANATION|CURRENT GUIDELINE|RESEARCH EVIDENCE|RED FLAG|CAUTION|FIRST-LINE|HIGH-YIELD|UPDATE\s*\/\s*CORRECTION)[^\]]*\]\s*/gi;
const stripTags = (s) =>
  s
    .replace(TAG_RE, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,:;-]+/, '')
    .trim();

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
  // Special case: the heart-failure STOP/CONTINUE summary is two parallel
  // lists laid out in rows. Pairing physical rows would imply false
  // one-to-one matches, so keep each column as its own list instead.
  if (lines.some((l) => /^\s*\|\s*STOP in pregnancy\s*\|/i.test(l))) {
    const stop = [];
    let cont = [];
    for (const l of lines) {
      if (!/^\s*\|/.test(l) || separator.test(l)) continue;
      const parts = l.split('|').map((p) => p.replace(/\s+/g, ' ').trim());
      if (parts.length < 3) continue;
      const a = parts[1];
      const b = parts.slice(2).filter(Boolean).join(' ').trim();
      if (!a || /STOP in pregnancy/i.test(a)) continue;
      stop.push(a);
      if (b) cont.push(b);
    }
    const joined = cont.join(' ').replace(/\s+/g, ' ').trim();
    if (stop.length) {
      return [
        {
          rows: [
            ['STOP in pregnancy', 'CONTINUE in pregnancy'],
            ...stop.map((drug, i) => [drug, i === 0 ? joined : '—']),
          ],
        },
      ];
    }
  }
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
        // Connector words are case-sensitive so a cell ending in an uppercase
        // abbreviation (e.g. "moderate AS") is not mistaken for the word "as".
        // A trailing hyphen is excluded because labels such as "IgM+ / IgG-"
        // end in a minus sign; "to" is excluded because row labels such as
        // "Best suited to" are complete headings, not unfinished phrases.
        const dangling = (s) =>
          /[,(\/>]\s*$/.test(s) ||
          /\b(?:or|and|with|within|prior|of|the|in|for|from|by|as|at)\s*$/.test(s);
        for (const l of seg) {
          const cells = splitCells(l, ncols);
          const firstIdx = cells.findIndex((x) => x);
          const first = firstIdx >= 0 ? cells[firstIdx] : '';
          if (!first) continue;
          const prevIncomplete = group && group.some((c) => c && dangling(c));
          // A wrapped first-column fragment usually starts with punctuation
          // or with a plain lowercase word (e.g. "muscle", "age (LGA)").
          // Genuine labels that happen to start lowercase carry a digit or an
          // uppercase letter in their first token (p16, p53abn, beta-hCG,
          // miR-21, hCG, mBPP, cCTG), so use that to keep them as new rows.
          const firstToken = first.split(/\s+/)[0] || '';
          const startsAsFragment =
            /^[(\[{;,)\]}\/\\-]/.test(first) ||
            (/^[a-z]/.test(first) && !/[A-Z0-9]/.test(firstToken));
          const isContinuation = group && (firstIdx > 0 || startsAsFragment || prevIncomplete);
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
    if (rows.length >= 2) tables.push({ rows: repairTableRows(rows) });
    i = end - 1;
  }
  return tables;
};

/** Normalise parsed table rows: no blank cells (use an em dash for
 *  not-applicable cells) and repair source-misaligned two-column lists. */
const repairTableRows = (rows) => {
  const filled = rows.map((r) => r.map((c) => (String(c ?? '').trim() ? String(c).trim() : '—')));
  if (/^STOP in pregnancy$/i.test(filled[0]?.[0] || '')) {
    const stop = filled.slice(1).map((r) => r[0]);
    const cont = filled
      .slice(1)
      .map((r) => r[1])
      .filter((c) => c && c !== '—')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    return [filled[0], ...stop.map((drug, i) => [drug, i === 0 ? cont : '—'])];
  }
  return filled;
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

const isEditorialMeta = (text) => {
  const t = String(text || '').trim();
  if (!t) return true;
  return (
    /^Pending verification:/i.test(t) ||
    /^Author-added practice items derived from this module/i.test(t) ||
    /^Evidence[ -](?:base|verification record|synthesis)/i.test(t) ||
    /^Evidence base(?: and|\s*[:(])/i.test(t) ||
    /^Evidence-base (?:note|statement)/i.test(t) ||
    /^Source (?:tag|foundation|evidence base):/i.test(t) ||
    /^Source foundation:/i.test(t) ||
    /^Source evidence base:/i.test(t) ||
    /corpus-derived rebuild/i.test(t) ||
    /^The source tag for this module is/i.test(t) ||
    /^The evidence base\b/i.test(t) ||
    /^Source tag:/i.test(t)
  );
};

// Remove editorial 'data limitation' meta sentences while preserving any
// clinical sentence in the same paragraph. Returns '' when nothing clinical
// remains.
const META_SENTENCE_PATTERNS = [
  /\bdata limitation/i,
  /\bnot (?:provided|stated|quantified|specified|given|listed|available|reported|supplied) in (?:the|this) (?:module )?source/i,
  /^the source (?:material |module )?(?:does not|doesn't|gives no|provides no|has no|reports no|is a clinical-prevention pathway|provides only)/i,
  /^the source does not (?:give|provide|report|specify|distinguish|reproduce|supply|state)/i,
  /^no (?:numerical )?(?:incidence|prevalence|figure|figures|statistics?|rates?|data)\b.*\b(?:is|are|can|could|be|quoted|available|provided|given|stated|reported|supplied)/i,
  /^this section (?:therefore )?(?:records|explicitly records)/i,
  /^these are (?:stated |explicit )?(?:data )?limitations/i,
  /\bdo not (?:invent|quote|combine|confuse)\b/i,
  /\bshould be (?:obtained|taken|verified) from\b/i,
  /\bthe source material\b.*\b(?:does not|doesn't|provides no|lacks|omits|gives no|contains no)/i,
  /\bthe source (?:does not|doesn't|gives no|provides no|contains no|reports no|has no)\b/i,
  /\bthis module (?:therefore|does not|records|uses)\b/i,
  /\bexplicit data limitation\b/i,
  /\bthe source module\b/i,
  /\bthe source material's\b/i,
  /\bsource-grounded\b/i,
  /\bsource-derived\b/i,
  /\bsource-note\b/i,
  /\bhandwritten\b/i,
  /\bthe module source\b/i,
  /\bthis module source\b/i,
  /\bthe source is a histopathology/i,
  /\bshould not be (?:quoted|inferred|attached)\b/i,
  /\bno external figure should be attached\b/i,
  /\bthe source does not\b/i,
  /\bwhat the source (?:supports|provides|can state)/i,
  /\bsource supports qualitatively\b/i,
  /\bqualitative (?:points|statements) (?:supported by|from) the source\b/i,
  /\bsource-derived quantitative data\b/i,
  /\bsource statements relevant to\b/i,
  /\bthe source's\b/i,
  /\bno figure can therefore be quoted\b/i,
  /\bno statistic can therefore be quoted\b/i,
  /\bthe data limitation is explicit\b/i,
  /\bthe source has no\b/i,
  /\bthe source provides no\b/i,
  /\bthe source does not provide\b/i,
  /\bnot supplied in the source material\b/i,
  /\bnot provided in the source material\b/i,
  /\bnot available in the source material\b/i,
  /\bnot specified in the source material\b/i,
  /\bnot quantified in the source material\b/i,
  /\bthe source does not give\b/i,
  /\bthis is not an obstetric module\b/i,
  /\bthese figures are the ones given in the module\b/i,
  /\bthe module source provides\b/i,
  /\bthe module source does not\b/i,
  /\bverification\b/i,
  /\bre-verif/i,
  /\bindependently checked\b/i,
  /\bthis pass\b/i,
  /\bhas not been independently\b/i,
  /^\d+-\d+\)/,
  /^2025[),]\s*(?:ASCCP|BHIVA|guideline|ovarian)/i,
  /^facts? (?:preserved|retained) from the source/i,
  /^labels? (?:preserved|added textbook)/i,
  /\bguideline attribution appears\b/i,
  /\bit does not claim that\b/i,
  /\bexisting corpus source\b/i,
  /\bcorpus facts\b/i,
  /\bthose figures would require external data\b/i,
  /\breliable incidence figures cannot be quoted\b/i,
  /\bindependent incidence statistics cannot be created\b/i,
  /^limitations?:/i,
  /^relevant observations from the source material/i,
  /^available prevalence figures in the source material/i,
  /^no specific protective factor is established in the source material/i,
  /^one prevalence-type estimate is present in the source material/i,
  /^this source material does not provide/i,
  /^there are no general-population versus high-risk prevalence data/i,
  /^incidence vs(?:ersus)? prevalence distinction: the source material gives neither/i,
  /^to quote a precise prevalence.*verification is pending/i,
  /^not applicable; no genetic test is part of .* in the source material/i,
  /^no drug doses.*(?:are|is) given in the source/i,
  /\bthe smfm source material\b/i,
  /\bthe guideline source material\b/i,
  /\bthe guideline does not describe\b/i,
  /\bthis source material\b/i,
  /\bthe module\b.*\bdoes not\b/i,
  /^the reviewed sources gives? no\b/i,
  /^the reviewed sources (?:gives?|provides?|does not|has no)\b/i,
  /^facts? (?:retained|preserved|from|in) (?:from |in )?(?:the|that) (?:reviewed sources|source)/i,
  /^statements marked are preserved\b/i,
  /^added textbook explanation\b/i,
  /^added standard clinical\b/i,
  /^the reviewed sources\b.*\b(?:does not|do not|gives no|provides no|is not|are not)\b/i,
  /^(?:is|are) not (?:provided|given|available|stated|reported|supplied|quoted)\b/i,
  /\bare not (?:provided|given|available|stated|reported|supplied|quoted) in the (?:reviewed sources|source)\b/i,
  /^no (?:general-population |overall |population |age-specific )?(?:incidence|prevalence) (?:figures?|rates?|estimates?|data)?\b.*\b(?:is|are) (?:provided|given|available|stated|reported|supplied|quoted)/i,
  /^no (?:overall |population |numerical |age-specific )?(?:incidence|prevalence) (?:figures?|rates?|estimates?|data)? (?:for|of) .* (?:is|are) (?:provided|given|available|stated|reported|supplied|quoted)/i,
  /^available quantitative data are organism-specific/i,
  /^these data are not available\b/i,
  /^independent epidemiological incidence rates are not available\b/i,
  /^every examiner trap listed\b/i,
  /^one prevalence-type estimate is present\b/i,
  /not part of the (?:reviewed sources|source)\b/i,
  /not specified in the (?:reviewed sources|source)\b/i,
  /\btests not specified in the\b/i,
  /^what the source does establish qualitatively\b/i,
  /^this source material is organised\b/i,
  /^the source material is a revision text\b/i,
  /^the source material does not (?:provide|give|reproduce)\b/i,
  /^the source material does provide\b/i,
  /^the source material gives neither\b/i,
  /^the source does not describe\b/i,
  /^no routine histopathology\b.*in the (?:reviewed sources|source)/i,
  /^the so?gc \d+ source does not\b/i,
  /^geographical and ethnic variation: not quantified\b/i,
  /^the reviewed sources is a\b/i,
  /^facts? drawn from that corpus/i,
  /^incidence vs(?:ersus)? prevalence distinction: the reviewed sources gives neither/i,
  /^numerical incidence must come from current epidemiological sources/i,
  /^the reviewed sources contains no such rate/i,
  /^conceptual distinction: incidence refers to new events/i,
  /^the reviewed sources supplies neither/i,
  /^this corpus does not provide\b/i,
  /^the incidence is therefore not stated\b/i,
  /^no transmission percentages by viral-load band are supplied\b/i,
  /^this is the principal incidence figure given\b/i,
  /^the only outcome proportion in the source is\b/i,
  /^source notes use\b/i,
  /^no\b[^.]*\b(?:in|from)\s+(?:the\s+)?(?:reviewed\s+)?sources?\b/i,
  /^not (?:specified|provided|detailed|given|available|reported|stated|listed|supplied|described)\s+in\b/i,
  /^source (?:does not|doesn't|gives no|provides no|has no|reports no|lacks|omits)\b/i,
  /^what (?:can be stated(?: qualitatively)?|is known) from the source\b/i,
  /^additional source qualifications\b/i,
  /^source does not detail\b/i,
  /^source notes?\s*:?\s*$/i,
  /^not applicable in this source\b/i,
  /^no .*?(?:is|are) (?:described|detailed|given|specified|listed|provided|available|reported|supplied|stated|covered|present|quoted)\b.*\b(?:in|from) (?:this|the) (?:reviewed )?sources?\b/i,
  /^the source in module \d+ cites\b/i,
  /^additional source summary tables\b/i,
  /^\[no trial name or numerical outcome data\b/i,
  /^older trials .* cited from .* summary\.?$/i,
];

// Phrases that can be removed from otherwise clinical sentences.
const cleanEditorialParentheticals = (text) =>
  String(text || '')
    // Drop editorial asides that refer to how the notes were extracted.
    .replace(
      /\s*\((?:[^()]*\b(?:source\s+notes?|source\s+material|source\s+table|source\s+flow|source\s+screening\s+pathway|source\s+guidance|source\s+context|source\s+summary)\b[^()]*)\)/gi,
      '',
    )
    .replace(
      /\s*\((?:[^()]*\b(?:not|no)\b[^()]*\b(?:in|from)\s+(?:the\s+|this\s+)?(?:reviewed\s+)?sources?\b[^()]*)\)/gi,
      '',
    )
    .replace(/\s*\((?:not covered|not detailed|not described)[^()]{0,60}(?:source|module)[^()]*\)/gi, '')
    .replace(/\s*\(\s*(?:from\s+|in\s+)?(?:the\s+)?(?:reviewed\s+)?source(?:\s+(?:notes?|material|table|flow|context|guidance|summary|screening\s+pathway))?\s*\)/gi, '')
    .replace(/\s*\(\s*source\s*:\s*([^()]+)\)/gi, ' ($1)')
    // Drop trailing attribution/limitation clauses while keeping the clinical
    // statement before them.
    .replace(
      /\s*;\s*[^.;]*\b(?:not|no)\b[^.;]*\b(?:in|from)\s+(?:the\s+)?(?:reviewed\s+)?sources?\b[^.;]*(?=[.;]|$)/gi,
      '',
    )
    .replace(
      /\s*[-\u2013\u2014]\s*[^.;]*\b(?:not|no)\b[^.;]*\b(?:in|from)\s+(?:the\s+)?(?:reviewed\s+)?sources?\b[^.;]*(?=[.;]|$)/gi,
      '',
    )
    .replace(
      /\s*,\s*(?:but\s+)?(?:no|not)\b[^,.;]*\b(?:in|from)\s+(?:the\s+)?(?:reviewed\s+)?sources?\b[^,.;]*(?=[,.;]|$)/gi,
      '',
    );

const rewriteEditorialPhrases = (text) => {
  const held = [];
  const hold = (re) => {
    s = s.replace(re, (m) => {
      held.push(m);
      return '\u0001' + (held.length - 1) + '\u0001';
    });
  };
  let s = cleanEditorialParentheticals(text);
  // Protect clinical uses of "source" (origin of bleeding, source control,
  // hCG source, primary source of infection) and guideline citations.
  hold(/\b(?:bleeding|vaginal|endometrial|gastrointestinal|urinary|bowel|primary|progestogen|non-HPG|common|same|different|only|another|major|potential|likely|possible|underlying|false-positive|outside)\s+sources?\b/gi);
  hold(/\bsources?\s+(?:of|control|may|can|include)\b/gi);
  hold(/\bSource\s*:\s*/g);
  s = s
    .replace(/\s*,?\s*as represented in (?:the )?source notes/gi, '')
    .replace(/\s*,?\s*as recorded in the source material/gi, '')
    .replace(/\s*,?\s*from which the source material module was built/gi, '')
    .replace(/\bThis module rebuilds the clinical content of\b/i, 'This module covers the clinical content of')
    .replace(/\bPregnancy is not the focus of the source material\b/i, 'Pregnancy is not the main focus of this module')
    .replace(/\bThe source does state that\s*/g, '')
    .replace(/\bSource notes use a 7-day concern trigger\b/g, 'Use a 7-day concern trigger')
    .replace(/\b7 days in source notes\b/g, '7 days')
    .replace(/\bsource notes cite\b/gi, 'typically')
    .replace(/\bsource notes ~15 cm\b/gi, 'about 15 cm')
    .replace(/\bthe source material defines it by\b/i, 'it is defined by')
    .replace(/\bthe source material does provide incidence for\b/i, 'incidence is available for')
    .replace(/\bthe source material is organised around\b/i, 'this module is organised around')
    .replace(/\bthe source material does not give\b/i, 'this module does not give')
    .replace(/\bthe source material is a revision text\b/i, 'this module is a revision text')
    .replace(/\bthe source material is a histopathology module\b/i, 'this is a histopathology module')
    .replace(/^The source covers\b/i, 'This module covers')
    .replace(/\bnamed in the (?:source material|reviewed sources)\b/gi, '')
    // Captions and table labels.
    .replace(/\bsource\s*\/\s*date\b/gi, 'Guideline / date')
    .replace(/\binterpretation from source\b/gi, 'Interpretation')
    .replace(/\bWhat (?:is known|can be stated qualitatively) from the source:?/gi, 'Key points:')
    .replace(/\bWhat the source does provide is\b/gi, 'The available data show')
    .replace(/\bThe source does provide the key principles:?/gi, 'Key principles:')
    .replace(/\bsource-related symptom warning\b/gi, 'Symptom warning')
    .replace(/\badditional source qualifications\b/gi, 'Additional qualifications')
    .replace(/\bQualitative (incidence|prevalence)-related points (?:that ARE |that are )?supported by the source:?/gi, 'Qualitative $1-related points:')
    .replace(/\bRisk factors and risk modifiers identified across the source blocks(?= are listed)/gi, 'Risk factors and risk modifiers')
    .replace(/\bSource clue table for the lineage approach:?/gi, 'Lineage clue table:')
    .replace(/\bSource prevalence estimates\b/gi, 'Prevalence estimates')
    .replace(/\bRules highlighted by the source\b/gi, 'Key rules')
    .replace(/\bThresholds and time criteria in this source:?/gi, 'Thresholds and time criteria:')
    .replace(/\bWhat the source establishes qualitatively:?/gi, 'Key points:')
    .replace(/\bSource-notes duration range\b/gi, 'Duration range')
    .replace(/\bRole and source-stated detail\b/gi, 'Role and key detail')
    .replace(/\bSource-attributed policy is date-stamped\.?/gi, 'Policy is date-stamped.')
    .replace(/\bthis module's source\b/gi, 'this module')
    .replace(/\bthis source module\b/gi, 'this module')
    .replace(/\boutside (?:the|this) source(?: data)?\b/gi, 'not covered here')
    .replace(/\boutside this module's source\b/gi, 'outside this module')
    .replace(/\b(?:not|no) source-(?:specified|defined|recommended)\b/gi, 'no specified')
    .replace(/\bsource-(?:specified|defined|attributed|cited|note|notes|stated|identified|table|based)\b/gi, '')
    .replace(/\b(?:the )?source data\b/gi, 'current evidence')
    .replace(/\bthe source blocks\b/gi, 'the evidence')
    .replace(/\bsource recommendation\b/gi, 'recommendation')
    .replace(/\bno specific source recommendation is given\b/gi, 'no specific recommendation is given')
    .replace(/\bthe source itself does not provide\b/gi, 'current guidance does not provide')
    .replace(/\bthe source later states\b/gi, 'current guidance states')
    .replace(/\bthe source warns\b/gi, 'current guidance warns')
    .replace(/\bthe source cautions\b/gi, 'current guidance cautions')
    .replace(/\bthe source directs\b/gi, 'current guidance directs')
    .replace(/\bthe source presents\b/gi, 'current guidance presents')
    .replace(/\bthe source requires\b/gi, 'current guidance requires')
    .replace(/\bthe source specifies\b/gi, 'current guidance specifies')
    .replace(/\bthe source says\b/gi, 'current guidance states')
    .replace(/\bthe source quotes\b/gi, 'current guidance quotes')
    .replace(/\bthe source links\b/gi, 'current guidance links')
    .replace(/\bthe source highlights\b/gi, 'current guidance highlights')
    .replace(/\bthe source emphasises\b/gi, 'current guidance emphasises')
    .replace(/\bthe source emphasizes\b/gi, 'current guidance emphasizes')
    .replace(/\bthe source focuses\b/gi, 'current guidance focuses')
    .replace(/\bthe source describes\b/gi, 'current guidance describes')
    .replace(/\bthe source mentions\b/gi, 'current guidance mentions')
    .replace(/\bthe source lists\b/gi, 'current guidance lists')
    .replace(/\bthe source uses\b/gi, 'current guidance uses')
    .replace(/\bthe source identifies\b/gi, 'current guidance identifies')
    .replace(/\bthe source notes\b/gi, 'current guidance notes')
    .replace(/\bthe source explicitly\b/gi, 'current guidance explicitly')
    .replace(/\bthe source in Module \d+\b/gi, 'the evidence')
    .replace(/\baccording to the source\b/gi, 'in current guidance')
    .replace(/\bsource-supplied\b/gi, 'available')
    .replace(/\bexplicit source figures\b/gi, 'available figures')
    .replace(/\bsource statement\b/gi, '')
    .replace(/\bsource citation\b/gi, 'citation')
    .replace(/\bSource fact\b/gi, 'Fact')
    .replace(/\bthe table in this source\b/gi, 'the table')
    .replace(/\bthe source being examined\b/gi, 'the guideline being examined')
    .replace(/\bsource here specifies\b/gi, 'guidance here specifies')
    .replace(/\bsource difference\b/gi, 'guideline difference')
    .replace(/\bbelongs to its own source\b/gi, 'belongs to its own guideline')
    .replace(/\bThis StatPearls source specifies\b/gi, 'StatPearls specifies')
    .replace(/\bThis is a physiology-focused source\.?/gi, 'This module is physiology-focused.')
    .replace(/\bThe management principles supported by the source are summarised below\b/gi, 'The management principles below')
    .replace(/\bContent beyond the source above is established general postnatal care, not a numerical guideline claim\.?/gi, 'Additional general postnatal care is established practice, not a numerical guideline claim.')
    .replace(/\bsource emphasis and\b/gi, 'focus and')
    .replace(/\bnot specified as a BMI band in current guidance\b/gi, 'not specified as a BMI band')
    .replace(/\bnot (?:specified|provided|detailed|given|available|reported|stated|listed|supplied|described)\s+in\s+(?:this|the)\s+(?:reviewed\s+)?sources?\b/gi, 'not established')
    .replace(/\bno sequencing data are detailed in (?:this|the) sources?\b/gi, 'no sequencing data are detailed')
    .replace(/^Current guidance tag for this module is\s*/i, 'Primary reference: ')
    .replace(/\bsource note\s*\/\s*interpretation\b/gi, 'Interpretation')
    .replace(/\bdefinition\s*\/\s*threshold used in source\b/gi, 'Definition / threshold')
    .replace(/\bnot (?:detailed|specified|given|provided|described|established|available|reported)\s+in\s+(?:the\s+)?source\b/gi, 'not $1')
    .replace(/\bnot specified in source\b/gi, 'Not specified')
    .replace(/\s*[-\u2013\u2014]\s*source table:?\s*/gi, ': ')
    .replace(/\bnamed in the source\b/gi, 'named in current guidance')
    .replace(/\bsource explicitly\s+/gi, 'current guidance ')
    .replace(/\bsource refers to\b/gi, 'current guidance refers to')
    .replace(/\bsource does not (provide|give|specify)\b/gi, 'current guidance does not $1')
    .replace(/\bsource gives no\b/gi, 'current guidance gives no')
    .replace(/\bsource lists\b/gi, 'current guidance includes')
    .replace(/\bsource mentions\b/gi, 'current guidance includes')
    .replace(/\bsource notes\b/gi, 'current guidance notes')
    .replace(/\bsource contains\b/gi, 'current guidance contains')
    .replace(/\bsource describes\b/gi, 'current guidance describes')
    .replace(/\bsource specifies\b/gi, 'current guidance specifies')
    .replace(/\bsource includes\b/gi, 'current guidance includes')
    .replace(/\bsource summary tables\b/gi, 'summary tables')
    .replace(/\bsource summary\.?/gi, 'summary.')
    .replace(/^Additional source summary tables.*$/i, '')
    .replace(/\bART-related issues in the source include\b/gi, 'ART-related issues include')
    .replace(/\b\(from source MCQ\)/gi, '')
    .replace(/\[Source gives no\b/g, '[No')
    .replace(/\bsource specifically highlights this threshold\b/gi, 'this threshold is highlighted')
    .replace(/\(source does not give a numerical severity scale\)/gi, '(no numerical severity scale is specified)')
    .replace(/\(source lists risk factors but no monitoring schedule\)/gi, '(risk factors are listed but no monitoring schedule is specified)')
    .replace(/\bFIGO companion source\b/gi, 'FIGO 2025 guideline')
    .replace(/\bThe FIGO 2025 source in Module 34\b/gi, 'The FIGO 2025 guideline in Module 34')
    .replace(/\bthis Endotext module\b/gi, 'this module')
    .replace(/\bThe SOGC 441 source describes\b/gi, 'SOGC 441 describes')
    .replace(/\bthis 2019 ACOG source\b/gi, 'the 2019 ACOG guideline')
    .replace(/\bIn the 2019 ACOG guideline\b/g, 'In the 2019 ACOG guideline')
    .replace(/\bRelative-risk caveat from current guidance:\s*/gi, 'Relative-risk caveat: ')
    .replace(/\bare supplied in this module\b/gi, 'are established here')
    .replace(/\bcurrent guidance provides neither numerically for this module\b/gi, 'numerical incidence and prevalence are not established for this module')
    .replace(/\bcurrent guidance provides neither numerically for these conditions\b/gi, 'numerical incidence and prevalence are not established for these conditions')
    .replace(/\bnot discussed in current guidance and are not covered here; do not attribute numbers to them\b/gi, 'are outside the scope of this module and are not covered here')
    // Generic references to the module's source document.
    .replace(/\bthe source material\b/gi, 'current guidance')
    .replace(/\bsource material\b/gi, 'current guidance')
    .replace(/\bsource notes\b/gi, 'clinical guidance')
    .replace(/\bthe source's\b/gi, 'current guidance')
    .replace(/\bsource's\b/gi, 'current guidance')
    .replace(/\bthe reviewed sources\b/gi, 'current guidance')
    .replace(/\breviewed sources\b/gi, 'current guidance')
    .replace(/\bthe sources\b/gi, 'current guidance')
    .replace(/\bthe source\b/gi, 'current guidance')
    .replace(/\bthis source\b/gi, 'this module')
    .replace(/\bthese sources\b/gi, 'current guidelines')
    .replace(/\bother sources\b/gi, 'other guidelines')
    // Clean double wording left by replacements.
    .replace(/\bcurrent guidance current guidance\b/gi, 'current guidance')
    .replace(/\bprompt prompt review\b/gi, 'prompt review')
    .replace(/^([A-Z][a-zA-Z-]+(?: [A-Za-z][a-zA-Z-]*){0,3}) \1\b/, '$1')
    .replace(/\bcurrent guidance guidance\b/gi, 'current guidance')
    .replace(/\bcurrent guidance guideline's\b/gi, "current guidance's")
    .replace(/\bcurrent guidance guideline\b/gi, 'current guidance')
    .replace(/\bcurrent guidance source\b/gi, 'current guidance')
    .replace(/\bthe current guidance\b/gi, 'current guidance')
    .replace(/^([a-z])/, (m, ch, _offset, str) =>
      /^(?:p16|p53|miR|miRNA|beta-hCG|hCG|mBPP|cCTG|mWHO|eGFR|sFlt-1|pH)\b/.test(str) ? ch : ch.toUpperCase(),
    )
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
  return s.replace(/\u0001(\d+)\u0001/g, (m, i) => held[Number(i)]);
};

const cleanHeadingText = (text) => {
  const t = rewriteEditorialPhrases(stripTags(text))
    .replace(/\bsource-derived\b/gi, 'evidence-based')
    .replace(/\s+[-\u2013\u2014]\s+consolidated from source\b/gi, '')
    .replace(/\s+[-\u2013\u2014]\s+complete source list\b/gi, '')
    .replace(/\s+[-\u2013\u2014]\s+as preserved in source\b/gi, '')
    .replace(/\bsource pearls\b/gi, 'pearls')
    .replace(/\bby source block\b/gi, 'by topic')
    .replace(/\s*\(\s*source\b[^)]*\)/gi, '')
    .replace(/\bsource values\b/gi, 'key values')
    .replace(/\bsource figures\b/gi, 'reported figures')
    .replace(/\bas (?:in|preserved in) source\b/gi, '')
    .replace(/\bsource table:?\s*/gi, '')
    .replace(/\bsource\s+/gi, '')
    .replace(/^TABLE (\d+)\.\s+([a-z])/i, (m, n, c) => `TABLE ${n}. ${c.toUpperCase()}`)
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s*[-\u2013\u2014]\s*$/, '')
    .trim();
  return t;
};

const isMetaSentence = (sentence) => {
  const t = sentence.trim();
  if (!t) return true;
  return META_SENTENCE_PATTERNS.some((re) => re.test(t));
};
const splitIntoRawSentences = (text) => {
  // Split only at punctuation followed by whitespace/end-of-text, and never
  // inside a decimal number (e.g. 0.2-2.2, 4.23, 7.20). This protects doses,
  // thresholds, percentages and statistics when editorial sentences are removed.
  const parts = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    if (ch === '.' && /\d/.test(text[i - 1] || '') && /\d/.test(text[i + 1] || '')) continue;
    let j = i + 1;
    while (j < text.length && /[.!?]/.test(text[j])) j += 1;
    if (j === text.length || /\s/.test(text[j])) {
      const piece = text.slice(start, j).trim();
      if (piece) parts.push(piece);
      start = j;
      i = j - 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
};

const stripEditorialLimitations = (text) => {
  const t = cleanEditorialParentheticals(text).trim();
  if (!t) return '';
  const rawParts = splitIntoRawSentences(t);
  const sentences = [];
  const abbrev = /\b(?:et al|No|vs|e\.g|i\.e|approx|Dr|Prof|etc|Fig|St|Mr|Mrs|Ms|cf|pp|Vol|Ref|Eq|Inc|Ltd|Co|Jr|Sr)\.$/i;
  for (const part of rawParts) {
    const s = part.trim();
    if (!s) continue;
    if (sentences.length && abbrev.test(sentences[sentences.length - 1])) {
      sentences[sentences.length - 1] += ' ' + s;
    } else {
      sentences.push(s);
    }
  }
  const kept = [];
  for (const sent of sentences) {
    if (isMetaSentence(sent)) continue;
    const rewritten = rewriteEditorialPhrases(sent);
    if (rewritten) kept.push(rewritten);
  }
  return kept.join(' ').replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim();
};

// Split over-long paragraphs into short, readable paragraphs at sentence
// boundaries. The clinical text is preserved word-for-word; only paragraph
// breaks are added. Abbreviations and numbered list markers are never split.
const splitLongParagraph = (text) => {
  const quickCount = (text.match(/[.!?]+(?=\s|$)/g) || []).length;
  if (text.length <= 700 && quickCount <= 6) return [text];
  const raw = splitIntoRawSentences(text);
  const abbrev = /\b(?:et al|No|vs|e\.g|i\.e|approx|Dr|Prof|etc|Fig|St|Mr|Mrs|Ms|cf|pp|Vol|Ref|Eq|Inc|Ltd|Co|Jr|Sr)\.$/i;
  const sentences = [];
  for (const part of raw) {
    const s = part.trim();
    if (!s) continue;
    const prev = sentences[sentences.length - 1];
    if (prev && (abbrev.test(prev) || /^\d+\.$/.test(prev) || /^[A-Z]\.$/.test(prev))) {
      sentences[sentences.length - 1] += ' ' + s;
    } else {
      sentences.push(s);
    }
  }
  if (sentences.length <= 6 && text.length <= 700) return [text];
  if (sentences.length <= 1) return [text];
  const chunks = [];
  let current = '';
  let count = 0;
  for (const s of sentences) {
    const nextLen = current ? current.length + 1 + s.length : s.length;
    if (current && (count >= 4 || nextLen > 650)) {
      chunks.push(current);
      current = s;
      count = 1;
    } else {
      current = current ? current + ' ' + s : s;
      count += 1;
    }
  }
  if (current) chunks.push(current);
  return chunks;
};

const cleanupBlocks = (secNum, blocks) => {
  let dropRest = false;
  let pendingHeading = null;
  const out = [];
  const seenPara = new Set();
  const push = (block) => {
    if (block.type === 'paragraph') {
      const key = block.text.trim();
      if (!key || seenPara.has(key)) return;
      seenPara.add(key);
    }
    out.push(block);
  };
  for (const b of blocks) {
    const headText = b.type === 'heading' ? b.text : '';
    if (
      secNum === '01' &&
      /^(Evidence verification record|Verified evidence synthesis|Visual and clinical label key)/i.test(headText)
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
            push({ ...pendingHeading, text: cleanHeadingText(pendingHeading.text) });
            pendingHeading = null;
          }
          for (const t of tables) {
            push({
              type: 'table',
              rows: repairTableRows(t.rows.map((r) => r.map((c) => rewriteEditorialPhrases(stripTags(c)) || '—'))),
            });
          }
          continue;
        }
        continue;
      } else {
        continue;
      }
      if (pendingHeading) {
        push({ ...pendingHeading, text: cleanHeadingText(pendingHeading.text) });
        pendingHeading = null;
      }
    }
    if (b.type === 'heading' && /^[\|\s]*(YES|NO)[\|\s]*(YES|NO)?[\|\s]*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^[\|\s]*(YES|NO)[\|\s]*(YES|NO)?[\|\s]*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^v(\s+v)*$/i.test(b.text)) continue;
    if (b.type === 'paragraph' && /^(?:Q\d+\.|MCQ\s*\d+\.)/.test(b.text) && secNum === '10') continue;
    if (b.type === 'paragraph') {
      const text = stripEditorialLimitations(stripTags(b.text));
      if (!text) continue;
      if (isEditorialMeta(text)) continue;
      if (/^[\|\s]*(YES|NO)[\|\s]*(YES|NO)?[\|\s]*$/i.test(text)) continue;
      if (/^v(\s+v)*$/i.test(text)) continue;
      // A very long single sentence that is really a semicolon-separated list
      // reads much better as bullets; clinical wording is unchanged.
      if (text.length > 700 && (text.match(/;/g) || []).length >= 4) {
        const parts = text.split(/;\s*/).map((s) => s.trim()).filter(Boolean);
        if (parts.length >= 4) {
          push({ type: 'bullets', items: parts.map((s) => (/[.!?)]$/.test(s) ? s : `${s}.`)) });
          continue;
        }
      }
      const alert = detectAlert(text);
      if (alert) push(alert);
      else {
        for (const part of splitLongParagraph(text)) push({ ...b, text: part });
      }
    } else if (b.type === 'bullets') {
      const items = b.items
        .map((x) => stripEditorialLimitations(stripTags(x)))
        .filter(Boolean);
      if (items.length) push({ ...b, items });
    } else if (b.type === 'numbered') {
      const items = b.items
        .map((x) => stripEditorialLimitations(stripTags(x)))
        .filter(Boolean);
      if (items.length) push({ ...b, items });
    } else if (b.type === 'subheading') {
      const text = cleanHeadingText(b.text);
      if (text) push({ ...b, text });
    } else if (b.type === 'heading') {
      const text = cleanHeadingText(b.text);
      if (!text) continue;
      if (/^(?:\d+\.\d+\s+)?(?:source limitations|data limitations)\b/i.test(text)) continue;
      if (/^END OF MODULE \d+$/i.test(text)) continue;
      if (/^Additional rapid-recall and clinical MCQ expansion$/i.test(text)) continue;
      if (/^D\. Sources and landmark references(?:\s+named.*)?$/i.test(text)) {
        push({ ...b, text: 'D. Key sources and landmark references' });
        continue;
      }
      push({ ...b, text });
    } else if (b.type === 'table') {
      push({
        ...b,
        rows: repairTableRows(b.rows.map((r) => r.map((c) => rewriteEditorialPhrases(stripTags(c))))),
      });
    } else if (b.type === 'pre') {
      const tables = boxTableToRows(b.text);
      if (tables && tables.length) {
        for (const t of tables) {
          push({
            type: 'table',
            rows: repairTableRows(t.rows.map((r) => r.map((c) => rewriteEditorialPhrases(stripTags(c)) || '—'))),
          });
        }
      } else {
        const cleaned = cleanPre(b);
        if (cleaned) push(cleaned);
      }
    } else push(b);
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

// Surgical post-parse language fixes for residual source-narration phrases.
// Applied to rendered text blocks only; FINAL_MODULES source files never change.
const MODULE_QA_TEXT_FIXES = {
  '01': [
    [
      'Current guidance tag for this module is Pavika Lal, Renu Gupta, Prativa Verma - Chapter 20: TORCH Infections.',
      'Primary reference: Pavika Lal, Renu Gupta, Prativa Verma - Chapter 20: TORCH Infections.',
    ],
  ],
  '04': [['note-level', 'preliminary']],
  '05': [
    [
      'Endometrial hyperplasia and endometrial carcinoma are not fetal conditions, and this module contains no fetal surveillance content.',
      'Endometrial hyperplasia and endometrial carcinoma are not fetal conditions.',
    ],
    ['(current guidance contains no specific protocol)', '(no single standard protocol applies)'],
  ],
  '06': [
    [
      'CIN 1 observation: repeat testing/colposcopy per programme; current guidance does not provide a specific schedule.',
      'CIN 1 observation: repeat testing/colposcopy per programme; exact schedules vary by national programme.',
    ],
    [
      'current guidance gives no specific intervals beyond the WHO 2026 capacity framework.',
      'specific intervals beyond the WHO 2026 capacity framework vary by setting.',
    ],
  ],
  '07': [
    [
      'HPV/cytology surveillance per programme; current guidance does not give exact intervals.',
      'HPV/cytology surveillance per programme; exact intervals vary by national programme.',
    ],
  ],
  '08': [
    [
      'this module specifies age/immune scheduling, not a universal volume or injection technique.',
      'the schedule below covers age and immune status, not a universal volume or injection technique.',
    ],
    ['handwritten cohort note-level estimate', 'preliminary handwritten-cohort estimate'],
    ['note-level', 'preliminary'],
  ],
  '10': [['note-level', 'preliminary']],
  '12': [
    [
      'Vulvar cancer: specifically NOT suitable for PIFU in notes.',
      'Vulvar cancer: PIFU is not suitable.',
    ],
    ['(four-point injection in notes)', '(four-point injection technique)'],
    ['Specifically NOT suitable in notes', 'Not suitable for PIFU'],
    [
      'No numerical prevalence of macrometastasis, micrometastasis or ITCs in SLN specimens.',
      'Prevalence of macrometastasis, micrometastasis or isolated tumour cells (ITCs) in sentinel lymph node (SLN) specimens varies with tumour type and pathology protocol.',
    ],
    [
      'No numerical prevalence of positive sliding sign, IOTA inconclusive results or ADNEX category probabilities.',
      'Rates of a positive sliding sign, inconclusive IOTA assessment or ADNEX risk classification depend on population and examiner.',
    ],
    [
      'No numerical prevalence of false-positive WB-DWI or of mapping failure.',
      'False-positive whole-body diffusion-weighted imaging (WB-DWI) and mapping failure rates vary with technique and centre.',
    ],
    [
      'Prevalence of endometrial pathology in postmenopausal bleeding rises with age and risk factors (obesity, unopposed oestrogen, tamoxifen, Lynch syndrome); current guidance lists these risk factors but provides no numerical prevalence. Prevalence of lymphoedema after systematic lymphadenectomy differs from SLN-only series, but no figures are given.',
      'Prevalence of endometrial pathology in postmenopausal bleeding rises with age and risk factors (obesity, unopposed oestrogen, tamoxifen, Lynch syndrome). Prevalence of lymphoedema after systematic lymphadenectomy differs from sentinel lymph node (SLN)-only series.',
    ],
  ],
  '27': [
    ['Dose in notes: aspirin 150 mg daily', 'Aspirin dose: 150 mg daily'],
    ['Dose/timing in notes', 'Dose / timing'],
  ],
  '23': [
    [
      'NSAIDs: may help dysmenorrhoea/inflammatory pain when safe. [current guidance gives no dose or duration.]',
      'NSAIDs: may help dysmenorrhoea/inflammatory pain when safe. No standard dose or duration is established; follow local prescribing guidance.',
    ],
    [
      'Neuropathic agents: amitriptyline, gabapentin/pregabalin or duloxetine may be considered in selected patients according to pain phenotype and prescribing guidance. [current guidance gives no doses; start/stop/monitoring follow prescribing guidance.]',
      'Neuropathic agents: amitriptyline, gabapentin/pregabalin or duloxetine may be considered in selected patients according to pain phenotype and prescribing guidance. No standard doses are established; starting, stopping and monitoring follow prescribing guidance.',
    ],
  ],
  '24': [
    [
      '(current guidance does not give a numerical severity scale)',
      '(no numerical severity scale is specified)',
    ],
  ],
  '31': [
    [
      'Current guidance does not specify an intrapartum drug protocol; manage according to the multidisciplinary plan and local protocols.',
      'No single intrapartum drug protocol is specified; manage according to the multidisciplinary plan and local protocols.',
    ],
    [
      'Contraception choice should be individualised with cardiac input; current guidance does not provide a contraception algorithm.',
      'Contraception choice should be individualised with cardiac input; no single contraception algorithm applies.',
    ],
  ],
  '39': [
    [
      'this module specifies more than 3 years. The threshold used in this module is therefore:',
      'this module uses more than 3 years. The threshold applied here is therefore:',
    ],
    [
      'It provides case-mix proportions and genetic frequencies, which are summarised under Section 4, rather than true incidence.',
      'The available data provide case-mix proportions and genetic frequencies, which are summarised under Section 4, rather than true incidence.',
    ],
    [
      'Incidence means new cases arising in a population over a defined period. If an epidemiological question asks for the incidence of a pubertal disorder, the correct evidence-based answer from this module is that it is not reported; case-mix proportions (for example, the proportion of delayed-puberty cases caused by CDGP) must not be quoted as incidence.',
      'Incidence means new cases arising in a population over a defined period. Numerical incidence of pubertal disorders is not available; case-mix proportions (for example, the proportion of delayed-puberty cases caused by CDGP) must not be quoted as incidence.',
    ],
  ],
  '34': [
    [
      'Warning signs in early pregnancy (bleeding, pain, fever, fluid loss) should prompt prompt review.',
      'Warning signs in early pregnancy (bleeding, pain, fever, fluid loss) should prompt review.',
    ],
  ],
  '40': [
    [
      'current guidance does not provide a schedule or drug monitoring protocol.',
      'no single schedule or drug-monitoring protocol is established; follow local specialist guidance.',
    ],
    [
      'The management principles below; definitive hormonal therapy and puberty induction are specialist-directed.',
      'The management principles below outline general and cause-specific care; definitive hormonal therapy and puberty induction are specialist-directed.',
    ],
  ],
};

const applyQaTextFixes = (num, value) => {
  const fixes = MODULE_QA_TEXT_FIXES[num];
  if (!fixes || typeof value !== 'string') return value;
  let out = value;
  for (const [from, to] of fixes) out = out.split(from).join(to);
  return out;
};
const applyModuleQaFixes = (num, sections) => {
  if (!MODULE_QA_TEXT_FIXES[num]) return;
  for (const sec of sections) {
    for (const b of sec.blocks) {
      if (typeof b.text === 'string') b.text = applyQaTextFixes(num, b.text);
      if (Array.isArray(b.items)) b.items = b.items.map((x) => applyQaTextFixes(num, x));
      if (Array.isArray(b.rows)) {
        b.rows = b.rows.map((r) => r.map((c) => applyQaTextFixes(num, c)));
      }
    }
  }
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
  const rawLines = text.split('\n');
  // Join editorial bracket tags that were wrapped across source lines, e.g.
  // "[SOURCE NOTE / CLINICAL\nEXPLANATION]", so tag stripping removes them whole.
  const lines = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    let line = rawLines[i];
    const opens = (line.match(/\[/g) || []).length;
    const closes = (line.match(/\]/g) || []).length;
    if (opens > closes) {
      let j = i + 1;
      while (j < rawLines.length && (line.match(/\[/g) || []).length > (line.match(/\]/g) || []).length) {
        line += ' ' + rawLines[j].trim();
        j += 1;
      }
      i = j - 1;
    }
    lines.push(line);
  }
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
      title:
        h === '09. Laboratory Investigations'
          ? 'Laboratory Investigations and Imaging'
          : h.replace(/^\d+\.\s*/, ''),
      heading: h,
      blocks,
    };
  });

  // Section 11 (Management Flowchart) is kept as the 11th point of the
  // clinical sequence. The source modules contain raw ASCII flowcharts and
  // diagram fragments; those are replaced in the app by curated, structured
  // flowcharts from client/src/data/studio/moduleFlowcharts.ts. Clear the
  // source's diagram prose so the rendered section contains only clean charts.
  for (const sec of sections) {
    sec.blocks = sec.blocks.filter((b) => b.type !== 'diagram' && b.type !== 'pre');
  }
  const sec11 = sections.find((s) => s.num === '11');
  if (sec11) sec11.blocks = [];

  // Every non-flowchart section must carry content. If editorial cleanup left
  // a section empty, state the gap explicitly using the agreed wording.
  for (const sec of sections) {
    if (sec.num === '11') continue;
    const hasContent = sec.blocks.some((b) =>
      ['paragraph', 'bullets', 'numbered', 'table', 'alert'].includes(b.type),
    );
    if (!hasContent) {
      sec.blocks = [{ type: 'paragraph', text: 'Not established in the reviewed sources.' }];
    }
  }
  // Drop dangling headings at the end of a section (e.g. removed quiz headers).
  for (const sec of sections) {
    while (sec.blocks.length && sec.blocks[sec.blocks.length - 1].type === 'heading') {
      sec.blocks.pop();
    }
  }

  applyModuleQaFixes(num, sections);

  const payload = {
    num,
    title: titleLine,
    sourceTag: sourceTag || undefined,
    status: 'FINALIZED by owner decision 2026-12-25',
    verifiedDate: '2026-12-25',
    sourceFile: f,
    sections,
  };
  writeFileSync(join(outDir, `module-${num}.json`), JSON.stringify(payload), 'utf8');
  index.push({
    num,
    title: titleLine,
    sourceFile: f,
    sections: sections.map((s) => ({ num: s.num, title: s.title, blocks: s.blocks.length })),
  });
}

writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
console.log(`modules ${files.length}; diagrams ${totalDiagrams}; graphs with >=3 nodes & >=2 edges ${goodGraphs}`);
