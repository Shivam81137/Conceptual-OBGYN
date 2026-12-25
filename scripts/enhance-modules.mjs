// Applies the verified 11-section expansion to all 40 modules:
//   1. Adds a retrieved-source "Verified evidence synthesis" subsection to Section 01.
//   2. Adds two elaborated content-section flowcharts per module (Sections 08 and 10).
//   3. Adds 5 new rapid-recall flashcards and 5 new clinical MCQs per module.
//
// Source files: .work/base-11-section/ (snapshot of the validated 11-section modules)
// Enhancement data: scripts/enhancements/module-NN.json
// Evidence data: .work/verification/evidence.json, enhanced-evidence.json,
//                evidence-synthesis.json
//
// Usage:
//   node scripts/fetch-enhanced-evidence.mjs
//   node scripts/build-evidence-synthesis.mjs
//   node scripts/enhance-modules.mjs

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const dir = join(root, 'FINAL_MODULES');
const baseDir = join(root, '.work', 'base-11-section');
const enhDir = join(root, 'scripts', 'enhancements');
const synthPath = join(root, '.work', 'verification', 'evidence-synthesis.json');

if (!existsSync(baseDir) || !readdirSync(baseDir).some((f) => /^Module_\d{2}_/.test(f))) {
  console.error('Missing .work/base-11-section snapshot. Copy validated 11-section modules there first.');
  process.exit(1);
}
if (!existsSync(synthPath)) {
  console.error('Missing .work/verification/evidence-synthesis.json. Run scripts/build-evidence-synthesis.mjs first.');
  process.exit(1);
}
const synthesis = JSON.parse(readFileSync(synthPath, 'utf8')).synthesis;

const files = readdirSync(baseDir)
  .filter((f) => /^Module_\d{2}_.*_Clinical_Revision\.txt$/.test(f))
  .sort();

const MODULE_HEADINGS = [
  '02. Definition',
  '09. Laboratory Investigations',
  '11. Management Flowchart',
];

const NON_ASCII_RE = /[^\x09\x0A\x0D\x20-\x7E]/;
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/u;

const wrapLine = (text, firstPrefix, contPrefix, width = 78) => {
  const words = String(text).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [firstPrefix.trimEnd()];
  const lines = [];
  let cur = firstPrefix;
  let first = true;
  for (const w of words) {
    const prefix = first ? firstPrefix : contPrefix;
    const candidate = cur === firstPrefix ? prefix + w : cur + ' ' + w;
    if (candidate.length > width && cur !== prefix && cur.trim()) {
      lines.push(cur.replace(/\s+$/, ''));
      cur = contPrefix + w;
      first = false;
    } else {
      cur = cur === firstPrefix ? prefix + w : candidate;
    }
  }
  if (cur.trim()) lines.push(cur.replace(/\s+$/, ''));
  return lines;
};

const wrapBlock = (text, firstPrefix, contPrefix, width = 78) =>
  wrapLine(text, firstPrefix, contPrefix, width).join('\n');

const insertBeforeHeading = (text, heading, block) => {
  const idx = text.indexOf('\n' + heading + '\n');
  if (idx < 0) throw new Error('Heading not found: ' + heading);
  // Also handle a leading separator line directly above the heading if present.
  return text.slice(0, idx) + '\n' + block.replace(/^\n+/, '').replace(/\n+$/, '') + '\n' + text.slice(idx);
};

const formatFlowchart = (fc, expectedIndex) => {
  if (!fc || typeof fc.label !== 'string' || !Array.isArray(fc.lines)) {
    throw new Error(`flowchart ${expectedIndex} invalid`);
  }
  const prefix = `[DIAGRAM ${expectedIndex}]`;
  if (!fc.label.startsWith(prefix)) throw new Error(`flowchart ${expectedIndex} label must start with ${prefix}`);
  if (!fc.lines.length) throw new Error('empty flowchart');
  for (const l of fc.lines) {
    if (NON_ASCII_RE.test(l)) throw new Error('non-ASCII in flowchart: ' + JSON.stringify(l));
    if (l.length > 84) throw new Error('flowchart line > 84 chars: ' + l.length + ' ' + l);
    if (l.trim().startsWith('```')) throw new Error('fence inside flowchart');
  }
  return `${fc.label}\n\`\`\`\n${fc.lines.join('\n')}\n\`\`\``;
};

const formatEvidenceSynthesis = (num) => {
  const s = synthesis[num];
  const lines = [];
  lines.push('Verified evidence synthesis (retrieved-source level)');
  lines.push('-'.repeat(54));
  lines.push(
    wrapBlock(
      'Access date: original source list retrieved 2026-12-24; abstract/page-level content below retrieved 2026-12-25.',
      '',
      '',
      78,
    ),
  );
  lines.push('');
  lines.push(
    wrapBlock(
      'Quotations below are verbatim excerpts from material actually returned by the sources listed in the Evidence verification record above (source numbers match that list). Punctuation and spacing are normalized to ASCII; [sic] marks a typographical error on the retrieved page; "..." marks an excerpt cut. This is retrieved abstract- or page-level evidence: it adds source-backed context and does not replace full-text line-by-line verification.',
      '',
      '',
      78,
    ),
  );
  lines.push('');
  if (!s || !s.entries || !s.entries.length) {
    lines.push('No retrieved-source excerpts were available for this module.');
  } else {
    for (const e of s.entries) {
      const label = e.label.replace(/\s*\(source \d+\)\s*$/, '');
      lines.push(`[Evidence source ${e.sourceNumber}: ${label}]`);
      for (const p of e.points) {
        const isNote = /^Bibliographic record retrieved/i.test(p);
        const quoted = isNote ? p : `"${p}"`;
        lines.push(wrapBlock(quoted, '  - ', '    '));
      }
      lines.push('');
    }
  }
  lines.push(
    wrapBlock(
      'Pending verification: full guideline texts were not downloaded for systematic line-by-line review; the retrieved statements above and the module flowcharts require clinician sign-off. This module is FINALIZED by owner decision dated 2026-12-25; these caveats remain documented.',
      '',
      '',
      78,
    ),
  );
  return lines.join('\n');
};

const formatQuizBlock = (enh) => {
  if (!Array.isArray(enh.flashcards) || enh.flashcards.length !== 5) {
    throw new Error('expected 5 flashcards');
  }
  if (!Array.isArray(enh.mcqs) || enh.mcqs.length !== 5) {
    throw new Error('expected 5 MCQs');
  }
  const out = [];
  out.push('Additional rapid-recall and clinical MCQ expansion');
  out.push('==================================================');
  out.push('');
  out.push(
    wrapBlock(
      'Author-added practice items derived from this module. They are part of the pending verification pass and are not claimed as independently full-text verified.',
      '',
      '',
      78,
    ),
  );
  out.push('');
  out.push('Extended rapid-recall flashcards (additional set)');
  out.push('------------------------------------------------');
  out.push('');
  enh.flashcards.forEach((f, i) => {
    const q = String(f.q || '').trim();
    const a = String(f.a || '').trim();
    if (!q || !a) throw new Error('empty flashcard');
    if (NON_ASCII_RE.test(q) || NON_ASCII_RE.test(a)) throw new Error('non-ASCII flashcard');
    if (EMOJI_RE.test(q) || EMOJI_RE.test(a)) throw new Error('emoji in flashcard');
    const n = 16 + i;
    out.push(wrapBlock(q, `  Q${n}. `, '       ', 78));
    out.push(wrapBlock(a, '  A. ', '     ', 78));
    out.push('');
  });
  out.push('Extended clinical MCQs (additional set)');
  out.push('--------------------------------------');
  out.push('');
  enh.mcqs.forEach((m, i) => {
    const stem = String(m.stem || '').trim();
    const options = Array.isArray(m.options) ? m.options.map((o) => String(o).trim()) : [];
    const answer = String(m.answer || '').trim().toUpperCase();
    const explanation = String(m.explanation || '').trim();
    if (!stem || options.length !== 5 || !/^[A-E]$/.test(answer) || !explanation) {
      throw new Error('invalid MCQ ' + (i + 1));
    }
    for (const o of options) {
      if (!/^[A-E][.)]\s+/.test(o)) throw new Error('bad option format: ' + o);
      if (NON_ASCII_RE.test(o)) throw new Error('non-ASCII option');
    }
    if (NON_ASCII_RE.test(stem) || NON_ASCII_RE.test(explanation)) throw new Error('non-ASCII MCQ');
    if (EMOJI_RE.test(stem) || EMOJI_RE.test(explanation)) throw new Error('emoji in MCQ');
    const n = 11 + i;
    out.push(wrapBlock(stem, `  MCQ ${n}. `, '           ', 78));
    options.forEach((o) => out.push(wrapBlock(o, '    ', '       ', 78)));
    out.push(`  Answer: ${answer}`);
    out.push(wrapBlock(explanation, '  Explanation: ', '               ', 78));
    out.push('');
  });
  return out.join('\n').replace(/\n+$/, '');
};

let built = 0;
const problems = [];
for (const f of files) {
  const num = f.slice(7, 9);
  const enhPath = join(enhDir, `module-${num}.json`);
  if (!existsSync(enhPath)) {
    problems.push(`${num}: missing ${enhPath}`);
    continue;
  }
  let enh;
  try {
    enh = JSON.parse(readFileSync(enhPath, 'utf8'));
  } catch (e) {
    problems.push(`${num}: invalid JSON (${e.message})`);
    continue;
  }
  try {
    if (!Array.isArray(enh.flowcharts) || enh.flowcharts.length !== 2) {
      throw new Error('expected exactly 2 flowcharts');
    }
    let text = readFileSync(join(baseDir, f), 'utf8').replace(/\r\n/g, '\n');

    // Owner-decision finalization (2026-12-25): the baseline snapshot predates
    // the finalization decision, so update its closing evidence-record sentence.
    text = text.replace(
      'This module is not marked FINALIZED pending the outstanding verification items and clinician sign-off.',
      'This module is FINALIZED by owner decision dated 2026-12-25; the outstanding verification items and clinician sign-off above remain documented caveats.',
    );

    // 1. Evidence synthesis in Section 01, immediately before Section 02.
    const synthBlock = formatEvidenceSynthesis(num);
    text = insertBeforeHeading(text, '02. Definition', '\n' + synthBlock + '\n');

    // 2. Flowchart 1 at the end of Section 08 Diagnosis (before Section 09).
    const fc1 = formatFlowchart(enh.flowcharts[0], 1);
    text = insertBeforeHeading(text, '09. Laboratory Investigations', '\n' + fc1 + '\n');

    // 3. Flowchart 2 at the end of Section 10 Management, followed by the extra quiz set,
    //    before Section 11.
    const fc2 = formatFlowchart(enh.flowcharts[1], 2);
    const quizBlock = formatQuizBlock(enh);
    text = insertBeforeHeading(text, '11. Management Flowchart', '\n' + fc2 + '\n\n' + quizBlock + '\n');

    // Added blocks are validated as ASCII above. The baseline itself is preserved
    // byte-for-byte apart from the insertions (some legacy baselines contain a
    // handful of accents/em dashes in pre-existing lines).
    writeFileSync(join(dir, f), text, 'utf8');
    built++;
  } catch (e) {
    problems.push(`${num}: ${e.message}`);
  }
}

console.log(`enhanced ${built}/${files.length} modules`);
if (problems.length) {
  console.log('problems:');
  for (const p of problems) console.log(' -', p);
  process.exit(1);
}
