// Validates scripts/enhancements/module-NN.json against schema, ASCII/layout rules,
// existing-module duplicate checks and numeric anchoring checks.
//
// Usage: node scripts/validate-enhancements.mjs [--strict]

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const strict = process.argv.includes('--strict');
const baseDir = join(root, '.work', 'base-11-section');
const enhDir = join(root, 'scripts', 'enhancements');
const baseFiles = readdirSync(baseDir).filter((f) => /^Module_\d{2}_.*_Clinical_Revision\.txt$/.test(f)).sort();

const NON_ASCII = /[^\x09\x0A\x0D\x20-\x7E]/;
const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9%<>=\s.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const wordSet = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 3));
const jaccard = (a, b) => {
  const A = wordSet(a);
  const B = wordSet(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
};
const numericTokens = (s) =>
  [...new Set((String(s).replace(/,/g, '').match(/\b\d+(?:\.\d+)?\b/g) || []).filter((n) => !/^(?:19|20)\d\d$/.test(n)))];
const stripEnhNumbering = (s) => String(s).replace(/^\s*(?:Q\s*\d+[.:]|MCQ\s*\d+[.:])\s*/i, '');

const report = [];
let totalIssues = 0;
let present = 0;
for (const f of baseFiles) {
  const num = f.slice(7, 9);
  const p = join(enhDir, `module-${num}.json`);
  if (!existsSync(p)) {
    report.push(`${num}: MISSING enhancement file`);
    continue;
  }
  present++;
  const base = readFileSync(join(baseDir, f), 'utf8').replace(/\r\n/g, '\n');
  let j;
  const issues = [];
  try {
    j = JSON.parse(readFileSync(p, 'utf8'));
  } catch (e) {
    report.push(`${num}: INVALID JSON ${e.message}`);
    totalIssues++;
    continue;
  }
  if (j.module !== num) issues.push(`module field is ${JSON.stringify(j.module)}`);
  if (!Array.isArray(j.flowcharts) || j.flowcharts.length !== 2) issues.push('must have 2 flowcharts');
  else {
    j.flowcharts.forEach((fc, idx) => {
      const prefix = `[DIAGRAM ${idx + 1}]`;
      if (!fc.label || !String(fc.label).startsWith(prefix)) issues.push(`flowchart ${idx + 1} label prefix`);
      if (!Array.isArray(fc.lines) || fc.lines.length < 14) issues.push(`flowchart ${idx + 1} too short (${fc.lines?.length})`);
      const lines = fc.lines || [];
      const maxLen = Math.max(0, ...lines.map((l) => l.length));
      if (maxLen > 84) issues.push(`flowchart ${idx + 1} max line ${maxLen}`);
      if (lines.some((l) => NON_ASCII.test(l))) issues.push(`flowchart ${idx + 1} non-ASCII`);
      if (!lines.some((l) => /[+][-]{2,}[+]/.test(l))) issues.push(`flowchart ${idx + 1} no ASCII box`);
      if (!lines.some((l) => /\||v|-->/.test(l))) issues.push(`flowchart ${idx + 1} no connector`);
      if (!lines.some((l) => /\bYES\b|\bNO\b|\?/i.test(l))) issues.push(`flowchart ${idx + 1} no decision branch`);
    });
  }
  const existingFlashQ = (base.match(/(?:^|\n)\s*(?:Q\d+[.:]|\d+\.\s*Q:?)\s*(.*(?:\n(?!\s*(?:A[.:]|Q\d))[^\n]*)*)/g) || []).join(' ');
  const existingMcqText = (base.match(/\bMCQ\s*\d+[.:][^\n]*(?:\n(?!(?:\s*MCQ\s*\d|11\.|10\.|Additional))[^\n]*)*/g) || []).join(' ');
  if (!Array.isArray(j.flashcards) || j.flashcards.length !== 5) issues.push('must have 5 flashcards');
  else {
    j.flashcards.forEach((f, i) => {
      const q = String(f.q || '').trim();
      const a = String(f.a || '').trim();
      if (!q || !a) issues.push(`flashcard ${i + 1} empty`);
      if (NON_ASCII.test(q) || NON_ASCII.test(a)) issues.push(`flashcard ${i + 1} non-ASCII`);
      if (q.length < 15) issues.push(`flashcard ${i + 1} short question`);
      if (jaccard(q, existingFlashQ) > 0.6) issues.push(`flashcard ${i + 1} overlaps existing flashcard (${jaccard(q, existingFlashQ).toFixed(2)})`);
      j.flashcards.forEach((g, k) => {
        if (k < i && jaccard(q, g.q) > 0.65) issues.push(`flashcard ${i + 1} duplicates new flashcard ${k + 1}`);
      });
    });
  }
  if (!Array.isArray(j.mcqs) || j.mcqs.length !== 5) issues.push('must have 5 MCQs');
  else {
    j.mcqs.forEach((m, i) => {
      const stem = String(m.stem || '').trim();
      const opts = Array.isArray(m.options) ? m.options.map((o) => String(o).trim()) : [];
      const ans = String(m.answer || '').trim().toUpperCase();
      const exp = String(m.explanation || '').trim();
      if (!stem || stem.length < 40) issues.push(`mcq ${i + 1} stem short/missing`);
      if (opts.length !== 5) issues.push(`mcq ${i + 1} options=${opts.length}`);
      opts.forEach((o, k) => {
        const letter = 'ABCDE'[k];
        if (!new RegExp(`^${letter}[.)]\\s+`).test(o)) issues.push(`mcq ${i + 1} option ${k + 1} bad prefix`);
      });
      if (!/^[A-E]$/.test(ans)) issues.push(`mcq ${i + 1} answer=${ans}`);
      if (!exp || exp.length < 20) issues.push(`mcq ${i + 1} explanation short/missing`);
      if (NON_ASCII.test(stem) || NON_ASCII.test(exp) || opts.some((o) => NON_ASCII.test(o))) issues.push(`mcq ${i + 1} non-ASCII`);
      if (jaccard(stem, existingMcqText) > 0.5) issues.push(`mcq ${i + 1} overlaps existing MCQ (${jaccard(stem, existingMcqText).toFixed(2)})`);
      j.mcqs.forEach((n2, k) => {
        if (k < i && jaccard(stem, n2.stem) > 0.6) issues.push(`mcq ${i + 1} duplicates new mcq ${k + 1}`);
      });
    });
  }
  // Numeric anchoring for established teaching content:
  // - Flowcharts and flashcards must not introduce numbers absent from the base module.
  // - MCQ explanations may use numbers from the question's own stem/options (for
  //   example a patient age, a CA125 value or a calculation), but any other number
  //   must already occur in the base module. MCQ stems/options routinely contain
  //   invented vignette values and distractor numbers, so they are not constrained.
  const baseNums = new Set(numericTokens(base));
  const missingNums = new Set();
  if (Array.isArray(j.flowcharts)) {
    for (const fc of j.flowcharts) {
      for (const l of fc.lines || []) {
        for (const n of numericTokens(l)) if (!baseNums.has(n)) missingNums.add(n);
      }
    }
  }
  if (Array.isArray(j.flashcards)) {
    for (const f of j.flashcards) {
      for (const t of [f.q, f.a]) {
        for (const n of numericTokens(t)) if (!baseNums.has(n)) missingNums.add(n);
      }
    }
  }
  if (Array.isArray(j.mcqs)) {
    for (const m of j.mcqs) {
      const questionNums = new Set(numericTokens([m.stem, ...(m.options || []), m.explanation].join(' ')));
      const allowed = new Set([...baseNums, ...questionNums]);
      for (const n of numericTokens(m.explanation)) if (!allowed.has(n)) missingNums.add(n);
    }
  }
  if (missingNums.size) {
    issues.push('numbers not found in module/question: ' + [...missingNums].join(', '));
  }

  if (issues.length) {
    totalIssues += issues.length;
    report.push(`${num}: ${issues.length} issue(s)`);
    for (const it of issues) report.push(`    - ${it}`);
  }
}
console.log(`checked ${present}/${baseFiles.length} present enhancement files; issues: ${totalIssues}`);
for (const r of report) console.log(r);
if (strict && (totalIssues || present !== baseFiles.length)) process.exit(1);
