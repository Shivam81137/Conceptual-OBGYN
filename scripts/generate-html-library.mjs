import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const txtDir = join(root, 'FINAL_MODULES');
const outDir = join(root, 'FINAL_MODULES_HTML');
mkdirSync(outDir, { recursive: true });

const HEADINGS = [
  'Topic / Clinical Overview',
  'Definition',
  'Incidence',
  'Prevalence',
  'Risk Factors',
  'Pathophysiology',
  'Clinical Features',
  'Diagnosis',
  'Laboratory Investigations',
  'Management',
  'Management Flowchart',
];

const HEADING_RE = /^(0[1-9]|1[01])\.\s+(Topic \/ Clinical Overview|Definition|Incidence|Prevalence|Risk Factors|Pathophysiology|Clinical Features|Diagnosis|Laboratory Investigations|Management|Management Flowchart)\s*$/;

const esc = (value) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const badgeLabels = [
  ['RED FLAG', 'badge-red'],
  ['CAUTION', 'badge-amber'],
  ['FIRST-LINE', 'badge-green'],
  ['HIGH-YIELD', 'badge-purple'],
  ['SOURCE NOTE', 'badge-slate'],
  ['CURRENT GUIDELINE', 'badge-teal'],
  ['RESEARCH EVIDENCE', 'badge-blue'],
  ['CLINICAL EXPLANATION', 'badge-grey'],
  ['UPDATE / CORRECTION', 'badge-crimson'],
  ['NOT VERIFIED', 'badge-amber'],
  ['PENDING', 'badge-amber'],
];

const applyBadges = (escaped) => {
  let out = escaped;
  for (const [label, cls] of badgeLabels) {
    out = out.replaceAll(`[${label}]`, `<span class="badge ${cls}">[${label}]</span>`);
  }
  return out;
};

const FENCE_RE = /^\s*```/;
const LABEL_RE =
  /^\[?(PATHWAY|DIAGRAM|FLOWCHART|ALGORITHM|FIGURE|CHART|CASCADE|TIMELINE|MATRIX|LADDER)\b/i;

const isStrongStructural = (line) => {
  if (!line.trim()) return false;
  if (/[+][-]{2,}[+]/.test(line)) return true;
  if (/^\s*\+[-+=]+\s*$/.test(line)) return true;
  if (/^\s*[|v^]\s*$/.test(line)) return true;
  if (/^\s*\|/.test(line)) return true;
  if (/^\s*\+-{2,}/.test(line)) return true;
  return false;
};

const isDiagramCandidate = (line) => {
  if (!line.trim()) return false;
  if (isStrongStructural(line)) return true;
  if (/^\s+\S/.test(line)) return true;
  if (/-->|->|=>|<--/.test(line)) return true;
  if (/^\s*[|^v+:\-]+\s*$/.test(line)) return true;
  return false;
};

const isListItem = (line) => /^\s*(?:[-*]|\d+[.)])\s+/.test(line);

const listKind = (line) => {
  if (/^\s*\d+[.)]\s+/.test(line)) return 'ol';
  if (/^\s*[-*]\s+/.test(line)) return 'ul';
  return null;
};

const stripListMarker = (line) => line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '');

const isSubheading = (line) => {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 160) return false;
  if (/^\d{2}\.\d+\s+/.test(trimmed)) return true;
  if (/^(Evidence verification record|Visual and clinical label key|Verified sources|Unverified or pending items|Verified evidence synthesis \(retrieved-source level\)|Additional rapid-recall and clinical MCQ expansion|Extended rapid-recall flashcards \(additional set\)|Extended clinical MCQs \(additional set\))$/i.test(trimmed)) return true;
  if (/^\[?(?:PATHWAY|DIAGRAM|FLOWCHART|ALGORITHM|FIGURE|CHART|CASCADE|TIMELINE|MATRIX|LADDER)(?:\s+\d|\s+[A-Z]\b|\s*[:\-])/i.test(trimmed)) return true;
  if (/^[A-J]\.\s+\S/.test(trimmed)) return true;
  if (/^Table\s+[0-9A-Z]+[:.]/i.test(trimmed)) return true;
  const letters = trimmed.match(/[A-Za-z]/g);
  if (letters && letters.length >= 4 && trimmed === trimmed.toUpperCase() && !/[.!?]$/.test(trimmed)) return true;
  return false;
};

// A diagram/table region starts at a line that is either structurally part of
// ASCII art (box borders, pipes, arrows) or an indented node label, provided a
// strong structural line occurs before the next blank line. Region boundaries
// stop at blank lines, fenced blocks, list items, or column-0 prose/headings.
const startsDiagramAt = (lines, i) => {
  const line = lines[i];
  if (!line || !line.trim()) return false;
  if (FENCE_RE.test(line)) return false;
  if (listKind(line)) return false;
  if (!isDiagramCandidate(line)) return false;
  for (let j = i; j < lines.length; j++) {
    if (!lines[j].trim()) return false;
    if (FENCE_RE.test(lines[j])) return false;
    if (isStrongStructural(lines[j])) return true;
  }
  return false;
};

const renderInlineBlock = (lines) => {
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (FENCE_RE.test(line)) {
      const block = [];
      i++;
      while (i < lines.length && !FENCE_RE.test(lines[i])) {
        block.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      while (block.length && !block[0].trim()) block.shift();
      while (block.length && !block[block.length - 1].trim()) block.pop();
      html.push(`<pre class="diagram" aria-label="Clinical diagram">${esc(block.join('\n'))}</pre>`);
      continue;
    }
    if (startsDiagramAt(lines, i)) {
      const block = [];
      while (i < lines.length) {
        if (!lines[i].trim()) break;
        if (FENCE_RE.test(lines[i])) break;
        if (!isDiagramCandidate(lines[i])) break;
        block.push(lines[i]);
        i++;
      }
      html.push(`<pre class="diagram" aria-label="Clinical diagram">${esc(block.join('\n'))}</pre>`);
      continue;
    }
    if (isSubheading(line)) {
      const trimmed = line.trim();
      const tag = LABEL_RE.test(trimmed) ? 'h4' : 'h3';
      html.push(`<${tag}>${applyBadges(esc(trimmed))}</${tag}>`);
      i++;
      continue;
    }
    const kind = listKind(line);
    if (kind) {
      const items = [];
      while (i < lines.length && isListItem(lines[i])) {
        const thisKind = listKind(lines[i]);
        if (thisKind !== kind) break;
        let item = stripListMarker(lines[i]);
        i++;
        while (
          i < lines.length &&
          lines[i].trim() &&
          !isListItem(lines[i]) &&
          !FENCE_RE.test(lines[i]) &&
          !startsDiagramAt(lines, i) &&
          !isSubheading(lines[i])
        ) {
          item += ' ' + lines[i].trim();
          i++;
        }
        items.push(`<li>${applyBadges(esc(item))}</li>`);
      }
      html.push(`<${kind} class="clinical-list">${items.join('')}</${kind}>`);
      continue;
    }
    const para = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !FENCE_RE.test(lines[i]) &&
      !startsDiagramAt(lines, i) &&
      !listKind(lines[i]) &&
      !isSubheading(lines[i])
    ) {
      para.push(lines[i].trim());
      i++;
    }
    if (para.length) html.push(`<p>${applyBadges(esc(para.join(' ')))}</p>`);
  }
  return html.join('\n');
};

const baseCss = `
:root {
  --navy: #16324f;
  --teal: #1f6f78;
  --teal-soft: #eaf4f5;
  --crimson: #9b2c2c;
  --crimson-soft: #fbeeee;
  --amber: #8a5a00;
  --amber-soft: #fdf5e6;
  --green: #276749;
  --green-soft: #edf7f0;
  --purple: #553c9a;
  --purple-soft: #f3effb;
  --slate: #475569;
  --slate-soft: #f1f5f9;
  --blue: #1d4e89;
  --blue-soft: #eaf1fa;
  --grey: #4b5563;
  --grey-soft: #f3f4f6;
  --ink: #1f2937;
  --muted: #5b6776;
  --line: #d8e0e8;
  --paper: #fbfcfe;
  --card: #ffffff;
  --sans: "Segoe UI", Tahoma, Arial, sans-serif;
  --serif: Georgia, Cambria, "Times New Roman", serif;
  --mono: Consolas, "Courier New", monospace;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--serif);
  font-size: 16px;
  line-height: 1.68;
}
a { color: var(--teal); }
.topbar {
  background: var(--navy);
  color: #fff;
  padding: 10px 24px;
  font-family: var(--sans);
  font-size: 13px;
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
  align-items: center;
}
.topbar a { color: #dbeafe; text-decoration: none; }
.topbar a:hover { text-decoration: underline; }
.page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 28px 24px 64px;
}
.document-header {
  background: var(--card);
  border: 1px solid var(--line);
  border-top: 5px solid var(--navy);
  border-radius: 8px;
  padding: 24px 28px;
  margin-bottom: 20px;
  box-shadow: 0 2px 10px rgba(22, 50, 79, 0.05);
}
.document-header h1 {
  margin: 0 0 8px;
  color: var(--navy);
  font-family: var(--sans);
  font-size: clamp(24px, 3vw, 34px);
  line-height: 1.2;
}
.document-header p {
  margin: 5px 0;
  color: var(--muted);
  font-size: 14px;
}
.document-header .badge { font-size: 11px; }
.section-nav {
  position: sticky;
  top: 0;
  z-index: 10;
  background: rgba(251, 252, 254, 0.96);
  border-bottom: 1px solid var(--line);
  padding: 10px 0;
  margin-bottom: 20px;
  font-family: var(--sans);
  font-size: 12px;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.section-nav a {
  text-decoration: none;
  color: var(--navy);
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 4px 10px;
}
.section-nav a:hover { border-color: var(--teal); color: var(--teal); }
.module-section {
  background: var(--card);
  border: 1px solid var(--line);
  border-left: 4px solid var(--teal);
  border-radius: 7px;
  padding: 22px 26px;
  margin: 0 0 18px;
  box-shadow: 0 1px 5px rgba(22, 50, 79, 0.04);
}
.module-section.flow-section { border-left-color: var(--crimson); background: #fffdfd; }
.module-section h2 {
  margin: 0 0 14px;
  color: var(--navy);
  font-family: var(--sans);
  font-size: 21px;
  border-bottom: 2px solid var(--teal-soft);
  padding-bottom: 8px;
}
.flow-section h2 { border-bottom-color: var(--crimson-soft); }
.section-num {
  display: inline-block;
  background: var(--teal);
  color: #fff;
  font-size: 12px;
  letter-spacing: 0.04em;
  border-radius: 4px;
  padding: 2px 7px;
  margin-right: 8px;
  vertical-align: 2px;
}
.flow-section .section-num { background: var(--crimson); }
h3 {
  color: var(--teal);
  font-family: var(--sans);
  font-size: 17px;
  margin: 22px 0 8px;
}
.flow-section h3 { color: var(--crimson); }
h4 {
  color: var(--navy);
  font-family: var(--sans);
  font-size: 14px;
  margin: 16px 0 6px;
  letter-spacing: 0.02em;
}
p { margin: 8px 0; }
.clinical-list { margin: 8px 0 12px 22px; padding: 0; }
.clinical-list li { margin: 4px 0; }
.badge {
  display: inline-block;
  font-family: var(--sans);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  border-radius: 3px;
  padding: 1px 5px;
  margin: 0 1px;
  vertical-align: 1px;
  white-space: nowrap;
}
.badge-red { background: var(--crimson-soft); color: var(--crimson); border: 1px solid #e8bdbd; }
.badge-amber { background: var(--amber-soft); color: var(--amber); border: 1px solid #ead6aa; }
.badge-green { background: var(--green-soft); color: var(--green); border: 1px solid #b7d7c2; }
.badge-purple { background: var(--purple-soft); color: var(--purple); border: 1px solid #d4c7ed; }
.badge-teal { background: var(--teal-soft); color: var(--teal); border: 1px solid #b8d9dc; }
.badge-blue { background: var(--blue-soft); color: var(--blue); border: 1px solid #bfd2e8; }
.badge-slate { background: var(--slate-soft); color: var(--slate); border: 1px solid #cbd5e1; }
.badge-grey { background: var(--grey-soft); color: var(--grey); border: 1px solid #d1d5db; }
.badge-crimson { background: #f5e1e1; color: #7f1d1d; border: 1px solid #d9a3a3; }
pre.diagram {
  margin: 12px 0 16px;
  padding: 14px 16px;
  overflow-x: auto;
  background: #f7f9fc;
  border: 1px solid var(--line);
  border-left: 4px solid var(--teal);
  border-radius: 5px;
  font-family: var(--mono);
  font-size: 12.5px;
  line-height: 1.32;
  color: #1e293b;
  tab-size: 4;
}
.flow-section pre.diagram { border-left-color: var(--crimson); background: #fcf8f8; }
.module-footer {
  color: var(--muted);
  font-family: var(--sans);
  font-size: 12px;
  margin-top: 26px;
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
.index-page h1 { font-family: var(--sans); color: var(--navy); font-size: 34px; margin-bottom: 6px; }
.index-page .lead { color: var(--muted); max-width: 780px; }
.search-wrap { margin: 20px 0; }
.search-wrap input {
  width: 100%;
  max-width: 480px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
  font-family: var(--sans);
  font-size: 15px;
}
.module-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
  gap: 14px;
  margin-top: 16px;
}
.module-card {
  display: block;
  text-decoration: none;
  background: var(--card);
  border: 1px solid var(--line);
  border-top: 4px solid var(--teal);
  border-radius: 7px;
  padding: 16px 18px;
  color: var(--ink);
  box-shadow: 0 1px 5px rgba(22, 50, 79, 0.04);
}
.module-card:hover { border-top-color: var(--navy); box-shadow: 0 4px 14px rgba(22, 50, 79, 0.1); }
.module-card .num { font-family: var(--sans); font-weight: 700; color: var(--crimson); font-size: 12px; letter-spacing: 0.05em; }
.module-card .title { font-family: var(--sans); font-weight: 650; color: var(--navy); margin: 4px 0 6px; line-height: 1.35; }
.module-card .meta { font-family: var(--sans); color: var(--muted); font-size: 12px; }
@media (max-width: 720px) {
  .page { padding: 16px 12px 42px; }
  .document-header, .module-section { padding: 16px; }
  .section-nav { position: static; }
}
@media print {
  body { background: #fff; font-size: 11px; }
  .topbar, .section-nav, .search-wrap { display: none !important; }
  .page { max-width: none; padding: 0; }
  .document-header, .module-section { box-shadow: none; break-inside: avoid; }
  pre.diagram { white-space: pre-wrap; overflow: visible; font-size: 9px; }
  a { color: inherit; text-decoration: none; }
}
`;

const parseModule = (text, filename) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const headerIndexes = [];
  lines.forEach((line, idx) => {
    const m = HEADING_RE.exec(line.trim());
    if (m) headerIndexes.push({ idx, num: m[1], title: m[2] });
  });
  const first = headerIndexes[0]?.idx ?? lines.length;
  const preamble = lines.slice(0, first).filter((l) => l.trim() && !/^[=\-]{3,}$/.test(l.trim()));
  const titleLine = preamble.find((l) => /^MODULE\s+\d+/i.test(l.trim())) || filename.replace(/_/g, ' ');
  const metadata = preamble.filter((l) => l !== titleLine);
  const sections = headerIndexes.map((h, i) => {
    const start = h.idx + 1;
    const end = i + 1 < headerIndexes.length ? headerIndexes[i + 1].idx : lines.length;
    const content = lines.slice(start, end).filter((l) => !/^[=\-]{3,}$/.test(l.trim()));
    return { ...h, content };
  });
  return { titleLine: titleLine.trim(), metadata, sections };
};

const renderModulePage = (filename, parsed) => {
  const synthTitle = parsed.titleLine.replace(/^MODULE\s+\d+\s*[—-]\s*/i, '').trim();
  const metaHtml = parsed.metadata
    .map((line) => {
      const trimmed = line.trim();
      if (/^(Source|Evidence|Document|Weightage|Short title|Clinical specialty)/i.test(trimmed)) {
        return `<p>${applyBadges(esc(trimmed))}</p>`;
      }
      return `<p>${applyBadges(esc(trimmed))}</p>`;
    })
    .join('\n');
  const nav = parsed.sections
    .map((s) => `<a href="#sec-${s.num}">${s.num} ${esc(s.title)}</a>`)
    .join('\n');
  const body = parsed.sections
    .map((s) => {
      const flowClass = s.num === '11' ? ' flow-section' : '';
      return `<section class="module-section${flowClass}" id="sec-${s.num}">
<h2><span class="section-num">${s.num}</span>${esc(s.title)}</h2>
${renderInlineBlock(s.content)}
</section>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(parsed.titleLine)}</title>
<style>${baseCss}</style>
</head>
<body>
<header class="topbar">
  <a href="index.html">Module Library</a>
  <span>${esc(parsed.titleLine)}</span>
</header>
<main class="page">
<header class="document-header">
  <h1>${esc(parsed.titleLine)}</h1>
  ${metaHtml}
</header>
<nav class="section-nav" aria-label="Module sections">
${nav}
</nav>
${body}
<footer class="module-footer">
  <p>11-section clinical revision module. Source verification status is recorded in Section 01. Clinical sign-off remains pending unless separately documented.</p>
  <p>File: ${esc(filename)}</p>
</footer>
</main>
</body>
</html>
`;
};

const files = readdirSync(txtDir)
  .filter((f) => /^Module_\d{2}_.*_Clinical_Revision\.txt$/.test(f))
  .sort();

const cards = [];
for (const filename of files) {
  const text = readFileSync(join(txtDir, filename), 'utf8');
  const parsed = parseModule(text, filename);
  const html = renderModulePage(filename, parsed);
  const outName = filename.replace(/\.txt$/i, '.html');
  writeFileSync(join(outDir, outName), html, 'utf8');
  const num = filename.match(/^Module_(\d{2})_/)?.[1] ?? '';
  const topic = parsed.titleLine.replace(/^MODULE\s+\d+\s*[—-]\s*/i, '').trim();
  const wordCount = text.trim().split(/\s+/).length;
  const diagramCount = (text.match(/\+[-]{2,}\+/g) || []).length;
  cards.push(`<a class="module-card" href="${esc(outName)}" data-search="${esc((num + ' ' + topic).toLowerCase())}">
  <div class="num">MODULE ${num}</div>
  <div class="title">${esc(topic)}</div>
  <div class="meta">${wordCount.toLocaleString()} words &middot; ${diagramCount} ASCII diagram/table boxes</div>
</a>`);
}

const indexHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>OB-GYN Clinical Revision Library</title>
<style>${baseCss}</style>
</head>
<body>
<header class="topbar"><span>OB-GYN Clinical Revision Library</span></header>
<main class="page index-page">
<h1>OB-GYN Clinical Revision Library</h1>
<p class="lead">40 modules in an 11-section clinical format, with ASCII flowcharts, structured tables, evidence verification records, and restrained colour formatting for readability.</p>
<div class="search-wrap">
  <label for="module-search" style="display:block;font-family:var(--sans);font-size:13px;color:var(--muted);margin-bottom:6px;">Search modules</label>
  <input id="module-search" type="search" placeholder="Search by module number or topic..." autocomplete="off">
</div>
<div class="module-grid" id="module-grid">
${cards.join('\n')}
</div>
<footer class="module-footer">
  <p>Generated from the validated TXT library. Clinical sign-off remains pending unless separately documented.</p>
</footer>
</main>
<script>
(function () {
  var input = document.getElementById('module-search');
  var cards = Array.prototype.slice.call(document.querySelectorAll('.module-card'));
  if (!input) return;
  input.addEventListener('input', function () {
    var q = input.value.trim().toLowerCase();
    cards.forEach(function (card) {
      card.style.display = !q || (card.getAttribute('data-search') || '').indexOf(q) !== -1 ? '' : 'none';
    });
  });
})();
</script>
</body>
</html>
`;
writeFileSync(join(outDir, 'index.html'), indexHtml, 'utf8');
console.log(`generated ${files.length} module HTML files + index.html in ${outDir}`);
