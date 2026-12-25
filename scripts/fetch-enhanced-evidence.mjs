// Retrieves abstract-level records for Europe PMC citations and page snapshots for
// official pages that were already fetched during the verification pass.
// Writes only what was actually retrieved to .work/verification/enhanced-evidence.json.
//
// Usage: node scripts/fetch-enhanced-evidence.mjs

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const evidencePath = join(root, '.work', 'verification', 'evidence.json');
const outPath = join(root, '.work', 'verification', 'enhanced-evidence.json');
const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'));

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&rsquo;|&#x2019;/g, "'")
    .replace(/&lsquo;|&#x2018;/g, "'")
    .replace(/&ldquo;|&rdquo;|&#x201C;|&#x201D;/g, '"')
    .replace(/&ndash;|&#x2013;/g, '-')
    .replace(/&mdash;|&#x2014;/g, '-')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));

const stripHtml = (html) =>
  decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<h[1-6][^>]*>/gi, '\n## ')
      .replace(/<\/h[1-6]>/gi, '\n')
      .replace(/<\/p>|<br\s*\/?>|<\/li>|<\/div>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

const cleanAbstract = (raw) => {
  if (!raw) return '';
  const text = String(raw)
    .replace(/<h4[^>]*>/gi, '\n## ')
    .replace(/<\/h4>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decode(text)
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
};

const fetchWithRetry = async (url, tries = 3) => {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': 'Conceptual-OBGYN clinical library verification (educational)' },
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
};

const pmids = new Map();
for (const num of Object.keys(evidence)) {
  for (const s of evidence[num].fetched || []) {
    if (s._sourceType === 'epmc') {
      const m = /PMID\s+(\d+)/i.exec(s.title || '') || /EXT_ID%3A(\d+)/.exec(s.url || '');
      if (m) {
        if (!pmids.has(m[1])) pmids.set(m[1], []);
        pmids.get(m[1]).push(num);
      }
    }
  }
}

const epmc = {};
let epmcOk = 0;
for (const pmid of pmids.keys()) {
  try {
    const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID%3A${pmid}&format=json&resultType=core&pageSize=1`;
    const raw = await fetchWithRetry(url);
    const json = JSON.parse(raw);
    const rec = json?.resultList?.result?.[0];
    if (!rec) throw new Error('no record');
    epmc[pmid] = {
      pmid,
      doi: rec.doi || '',
      title: rec.title || '',
      authorString: rec.authorString || '',
      journal: rec.journalInfo?.journal?.medlineAbbreviation || rec.journalInfo?.journal?.title || '',
      year: rec.pubYear || '',
      abstractText: cleanAbstract(rec.abstractText || ''),
      isOpenAccess: !!rec.isOpenAccess,
      inEPMC: !!rec.inEPMC,
      inPMC: !!rec.inPMC,
      pmcid: rec.pmcId || '',
      sourceUrl: url,
    };
    epmcOk++;
    console.log('EPMC ok', pmid, epmc[pmid].abstractText ? 'abstract' : 'NO ABSTRACT');
  } catch (e) {
    console.log('EPMC FAIL', pmid, e.message);
  }
  await new Promise((r) => setTimeout(r, 120));
}

const pages = {};
let pageOk = 0;
const seenPage = new Set();
for (const num of Object.keys(evidence)) {
  for (const s of evidence[num].fetched || []) {
    if (s._sourceType !== 'page') continue;
    if (seenPage.has(s.url)) continue;
    seenPage.add(s.url);
    try {
      const raw = await fetchWithRetry(s.url);
      const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(raw);
      const title = titleMatch ? decode(titleMatch[1]).replace(/\s+/g, ' ').trim() : '';
      const text = stripHtml(raw);
      pages[s.url] = { title, text, sourceUrl: s.url };
      pageOk++;
      console.log('page ok', s.url.slice(0, 90), 'chars', text.length);
    } catch (e) {
      console.log('page FAIL', s.url.slice(0, 90), e.message);
    }
  }
  await new Promise((r) => setTimeout(r, 100));
}

mkdirSync(join(root, '.work', 'verification'), { recursive: true });
writeFileSync(outPath, JSON.stringify({ fetchedAt: new Date().toISOString(), epmc, pages }, null, 2), 'utf8');
console.log(`saved ${outPath}; epmc ${epmcOk}/${pmids.size}; pages ${pageOk}/${seenPage.size}`);
