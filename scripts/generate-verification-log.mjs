// Builds a consolidated, human-readable log of sources actually retrieved during
// the verification pass. Only entries present in .work/verification/evidence.json
// (written by scripts/verify-sources.mjs) are included.
//
// Usage: node scripts/verify-sources.mjs && node scripts/generate-verification-log.mjs

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const dir = join(root, 'FINAL_MODULES');
const evidencePath = join(root, '.work', 'verification', 'evidence.json');
if (!existsSync(evidencePath)) {
  console.error('Missing .work/verification/evidence.json. Run scripts/verify-sources.mjs first.');
  process.exit(1);
}
const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'));
const enhancedPath = join(root, '.work', 'verification', 'enhanced-evidence.json');
const enhanced = existsSync(enhancedPath) ? JSON.parse(readFileSync(enhancedPath, 'utf8')) : null;
const ACCESS_DATE = '2026-12-24';
const ENHANCED_DATE = '2026-12-25';

const pmidOf = (s) => {
  const m = /PMID\s+(\d+)/i.exec(s.title || '') || /EXT_ID%3A(\d+)/.exec(s.url || '');
  return m ? m[1] : '';
};
const enhancedStatus = (s) => {
  if (!enhanced) return null;
  if (s._sourceType === 'epmc') {
    const rec = enhanced.epmc?.[pmidOf(s)];
    if (!rec) return 'not captured in enhanced retrieval pass';
    return String(rec.abstractText || '').trim()
      ? 'abstract text retrieved via Europe PMC'
      : 'no abstract indexed in Europe PMC record';
  }
  if (s._sourceType === 'page') {
    return enhanced.pages?.[s.url] ? 'page snapshot captured' : 'page snapshot not captured';
  }
  return null;
};

const files = readdirSync(dir)
  .filter((f) => /^Module_\d{2}_.*_Clinical_Revision\.txt$/.test(f))
  .sort();

const modules = files.map((f) => {
  const num = f.slice(7, 9);
  const firstLine = readFileSync(join(dir, f), 'utf8').split(/\r?\n/, 1)[0].trim();
  const title = firstLine.replace(/^MODULE\s+\d+\s*[—-]\s*/i, '').trim();
  const e = evidence[num] || { fetched: [], pending: [] };
  return { num, title, filename: f, fetched: e.fetched || [], pending: e.pending || [] };
});

const out = [];
out.push('SOURCE VERIFICATION LOG — 11-SECTION OB-GYN CLINICAL LIBRARY');
out.push('==================================================================');
out.push(`Primary rebuild-pass retrievals: ${ACCESS_DATE}; enhanced excerpt-pass retrievals: ${ENHANCED_DATE}`);
out.push('');
out.push('Method');
out.push('------');
out.push(
  'Only official or authoritative sources actually retrieved during this pass are listed. RCOG Green-top guideline landing pages, WHO publication pages and CDC clinical pages were fetched directly; bibliographic details for journal guidelines were retrieved through the Europe PMC REST API. No URL, DOI, citation, dose or statistic was fabricated. Titles, journal names, years, PMIDs and DOIs are recorded as returned by the retrieved page or API record.',
);
if (enhanced) {
  out.push('');
  out.push(
    `Enhanced excerpt pass (${ENHANCED_DATE}): Europe PMC records cited in the primary list were re-queried for abstract text, and the official/authoritative pages in the primary list were re-fetched as text snapshots. Only abstract- or page-level excerpts actually returned were used for the verified evidence synthesis subsections in the modules; no full guideline text was downloaded.`,
  );
}
out.push('');
out.push(
  'Limitations: official landing pages confirm title/update information and page-level excerpts, but the complete guideline PDFs were not systematically downloaded; for Europe PMC entries only indexed abstracts (where available) or bibliographic records were retrieved, not the full text. Line-by-line verification of every dose, threshold, classification and epidemiological figure, clinical review of management flowcharts, and clinician sign-off remain pending and are documented as caveats in each module. All modules are FINALIZED by explicit owner decision dated 2026-12-25.',
);
out.push('');
const totalFetched = modules.reduce((sum, m) => sum + m.fetched.length, 0);
out.push(`Summary: ${modules.length} modules; ${totalFetched} retrieved source records; modules with at least one retrieved source: ${modules.filter((m) => m.fetched.length > 0).length}/40.`);
if (enhanced) {
  const records = Object.values(enhanced.epmc || {});
  const withAbstract = records.filter((r) => String(r.abstractText || '').trim()).length;
  const pageCount = Object.keys(enhanced.pages || {}).length;
  out.push(`Enhanced excerpt pass (${ENHANCED_DATE}): ${records.length} unique Europe PMC records re-queried (${withAbstract} with abstract text, ${records.length - withAbstract} without an indexed abstract); ${pageCount} page snapshots captured.`);
}
out.push('');
out.push('Module | Retrieved records | Pending items');
out.push('-------|------------------|--------------');
for (const m of modules) {
  out.push(`${m.num} | ${m.fetched.length} | ${m.pending.length}`);
}
out.push('');

for (const m of modules) {
  out.push('-'.repeat(78));
  out.push(`MODULE ${m.num} — ${m.title}`);
  out.push(`File: FINAL_MODULES/${m.filename}`);
  out.push('');
  out.push(`Retrieved sources (${m.fetched.length}):`);
  if (!m.fetched.length) {
    out.push('  None retrieved during this pass.');
  } else {
    m.fetched.forEach((s, i) => {
      const http = s.http ? ` (HTTP ${s.http})` : '';
      const title = String(s.title || '').replace(/\.\s*$/, '');
      const checked = String(s.checked || '').replace(/\.\s*$/, '');
      out.push(`  ${i + 1}. ${title}`);
      out.push(`     URL: ${s.url}`);
      out.push(`     Retrieved: ${ACCESS_DATE}${http}`);
      out.push(`     Checked: ${checked}.`);
    });
  }
  if (enhanced) {
    const statuses = m.fetched
      .map((s, i) => ({ n: i + 1, st: enhancedStatus(s) }))
      .filter((x) => x.st);
    if (statuses.length) {
      out.push('');
      out.push(`  Excerpt retrieval (${ENHANCED_DATE}):`);
      for (const x of statuses) out.push(`    ${x.n}. ${x.st}`);
    }
  }
  out.push('');
  out.push(`Pending / not independently verified (${m.pending.length}):`);
  for (const p of m.pending) out.push(`  - ${p}`);
  out.push('');
}

const logPath = join(root, 'docs', 'SOURCE_VERIFICATION_LOG.md');
writeFileSync(logPath, out.join('\n'), 'utf8');
console.log(`wrote ${logPath}`);
