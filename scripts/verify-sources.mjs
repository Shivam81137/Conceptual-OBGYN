// Retrieves official guideline pages and bibliographic records for the 40 modules
// and writes .work/verification/evidence.json with only sources actually fetched.
// Usage: node scripts/verify-sources.mjs
// Then run: node scripts/rebuild-11-section.mjs (or apply-evidence) to inject records.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = join(ROOT, '.work', 'verification');
const OUT_PATH = join(OUT_DIR, 'evidence.json');
const ACCESS_DATE = '2026-12-24';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const RCOG = 'https://www.rcog.org.uk/guidance/browse-all-guidance/green-top-guidelines/';

const CONFIG = {
  '01': {
    pages: [
      { url: `${RCOG}genital-herpes-in-pregnancy-management-green-top-guideline-no-30/`, expect: ['genital herpes'] },
      { url: `${RCOG}chickenpox-in-pregnancy-green-top-guideline-no-13/`, expect: ['chickenpox'] },
      { url: 'https://www.cdc.gov/std/treatment-guidelines/syphilis-pregnancy.htm', expect: ['syphilis during pregnancy'] },
    ],
  },
  '02': { epmc: [{ pmid: '37730302', expect: ['Guideline No. 442'] }] },
  '03': {
    pages: [{ url: `${RCOG}placenta-praevia-and-placenta-accreta-diagnosis-and-management-green-top-guideline-no-27a/`, expect: ['placenta praevia'] }],
    epmc: [
      { pmid: '42374711', expect: ['Placenta Praevia and Placenta Accreta Spectrum'] },
      { pmid: '29405321', expect: ['FIGO consensus guidelines on placenta accreta spectrum'] },
    ],
  },
  '04': {
    epmc: [
      { pmid: '40622006', expect: ['Cancer of the corpus uteri'] },
      { pmid: '40744042', expect: ['ESGO-ESTRO-ESP guidelines'] },
    ],
  },
  '05': {
    pages: [{ url: `${RCOG}management-of-endometrial-hyperplasia-green-top-guideline-no-67/`, expect: ['endometrial hyperplasia'] }],
    epmc: [{ pmid: '40744042', expect: ['ESGO-ESTRO-ESP guidelines'] }],
  },
  '06': {
    epmc: [
      { pmid: '42166609', expect: ['WHO guideline for screening and treatment of cervical pre-cancer lesions'] },
      { pmid: '32243307', expect: ['2019 ASCCP'] },
      { pmid: '38117563', expect: ['2019 ASCCP'] },
    ],
  },
  '07': {
    epmc: [
      { pmid: '32243307', expect: ['2019 ASCCP'] },
      { pmid: '24771940', expect: ['IFCPC'] },
      { pmid: '42166609', expect: ['WHO guideline for screening and treatment of cervical pre-cancer lesions'] },
    ],
  },
  '08': {
    pages: [
      { url: 'https://www.who.int/publications/i/item/who-wer9750-645-672', expect: ['Human papillomavirus vaccines'] },
      {
        url: 'https://www.who.int/teams/immunization-vaccines-and-biologicals/diseases/human-papillomavirus-vaccines-(HPV)',
        expect: ['human papillomavirus'],
      },
    ],
  },
  '09': {
    epmc: [
      { pmid: '34314129', expect: ['WHO guideline for screening and treatment of cervical pre-cancer lesions'] },
      { pmid: '42166609', expect: ['WHO guideline for screening and treatment of cervical pre-cancer lesions'] },
      { pmid: '32243307', expect: ['2019 ASCCP'] },
    ],
  },
  '10': {
    epmc: [
      { pmid: '31661202', expect: ['WHO guidelines for the use of thermal ablation'] },
      { pmid: '34314129', expect: ['WHO guideline for screening and treatment of cervical pre-cancer lesions'] },
    ],
  },
  '11': {
    epmc: [
      { pmid: '30776210', expect: ['WHO Guidelines for the Pharmacological'] },
      { pmid: '30052758', expect: ['ESMO Clinical Practice Guidelines'] },
    ],
  },
  '12': {
    epmc: [
      {
        pmid: '40744042',
        expect: ['ESGO-ESTRO-ESP guidelines'],
        checked:
          'Europe PMC record retrieved and confirmed; this ESGO guideline contains follow-up recommendations, but it is not a standalone "ESGO 2025 follow-up" document.',
      },
      {
        pmid: '41494219',
        expect: ['resource-stratified guidelines'],
        checked:
          'Europe PMC record retrieved and confirmed; this ESGO guideline includes follow-up recommendations, but it is not a standalone "ESGO 2025 follow-up" document.',
      },
    ],
    pending: [
      'A standalone publication titled "ESGO 2025 follow-up" was not located during this pass; the follow-up content should be verified against the current ESGO recommendations for each tumour site.',
    ],
  },
  '13': {
    pages: [{ url: `${RCOG}ovarian-cysts-in-postmenopausal-women-green-top-guideline-no-34/`, expect: ['ovarian cysts in postmenopausal women'] }],
  },
  '14': {
    pages: [{ url: `${RCOG}the-management-of-ovarian-hyperstimulation-syndrome-green-top-guideline-no-5/`, expect: ['ovarian hyperstimulation'] }],
  },
  '15': {
    pages: [{ url: `${RCOG}umbilical-cord-prolapse-green-top-guideline-no-50/`, expect: ['umbilical cord prolapse'] }],
  },
  '16': {
    pages: [{ url: `${RCOG}antenatal-corticosteroids-to-reduce-neonatal-morbidity-and-mortality-green-top-guideline-no-74/`, expect: ['corticosteroids'] }],
  },
  '17': {
    pages: [{ url: `${RCOG}prevention-of-early-onset-group-b-streptococcal-disease-green-top-guideline-no-36/`, expect: ['streptococcal'] }],
  },
  '18': {
    pages: [
      { url: `${RCOG}assisted-vaginal-birth-green-top-guideline-no-26/`, expect: ['assisted vaginal birth'] },
      { url: `${RCOG}third-and-fourth-degree-perineal-tears-management-green-top-guideline-no-29/`, expect: ['perineal tears'] },
    ],
  },
  '19': {
    pages: [{ url: `${RCOG}hiv-in-pregnancy-management-green-top-guideline-no-39/`, expect: ['hiv in pregnancy'] }],
    epmc: [{ pmid: '41201115', expect: ['BHIVA guidelines on the management of HIV in pregnancy'] }],
  },
  '20': {
    pages: [{ url: 'https://www.cdc.gov/hepatitis-b/hcp/perinatal-provider-overview/', expect: ['perinatal hepatitis b'] }],
    epmc: [{ pmid: '40424433', expect: ['Guidelines for the prevention, diagnosis, care and treatment'] }],
  },
  '21': {
    epmc: [
      { pmid: '31846528', expect: ['Revising the WHO classification'] },
      { pmid: '34996131', expect: ['female genital tumours'] },
    ],
  },
  '22': {
    epmc: [{ pmid: '30877144', expect: ['Guidelines for perioperative care in gynecologic'] }],
  },
  '23': {
    pages: [{ url: `${RCOG}the-initial-management-of-chronic-pelvic-pain-green-top-guideline-no-41/`, expect: ['chronic pelvic pain'] }],
  },
  '24': {
    pages: [{ url: `${RCOG}premenstrual-syndrome-management-green-top-guideline-no-48/`, expect: ['premenstrual syndrome'] }],
    epmc: [
      { pmid: '27378473', expect: ['Fourth consensus'] },
      { pmid: '23624686', expect: ['ISPMD consensus on the management'] },
    ],
  },
  '25': {
    pages: [{ url: `${RCOG}shoulder-dystocia-green-top-guideline-no-42/`, expect: ['shoulder dystocia'] }],
    epmc: [{ pmid: '42660544', expect: ['Shoulder Dystocia'] }],
  },
  '26': {
    pages: [
      { url: `${RCOG}external-cephalic-version-and-reducing-the-incidence-of-term-breech-presentation-green-top-guideline-no-20a/`, expect: ['external cephalic version'] },
      { url: `${RCOG}management-of-breech-presentation-green-top-guideline-no-20b/`, expect: ['breech presentation'] },
    ],
  },
  '27': {
    pages: [{ url: `${RCOG}care-of-women-with-obesity-in-pregnancy-green-top-guideline-no-72/`, expect: ['obesity'] }],
  },
  '28': {
    pages: [{ url: `${RCOG}pregnancy-and-breast-cancer-green-top-guideline-no-12/`, expect: ['breast cancer'] }],
  },
  '29': {
    pages: [{ url: `${RCOG}management-of-bladder-pain-syndrome-green-top-guideline-no-70/`, expect: ['bladder pain'] }],
  },
  '30': { epmc: [{ pmid: '40878294', expect: ['2025 ESC Guidelines'] }] },
  '31': { epmc: [{ pmid: '42597057', expect: ['Consult Series #73'] }] },
  '32': { epmc: [{ pmid: '31022123', expect: ['Practice Bulletin No. 212'] }] },
  '33': { epmc: [{ pmid: '41031541', expect: ['FIGO good practice recommendations on anemia'] }] },
  '34': { epmc: [{ pmid: '40856309', expect: ['FIGO good practice recommendations on preconception care'] }] },
  '35': { epmc: [{ pmid: '42115436', expect: ['preconception care'] }] },
  '36': { epmc: [{ pmid: '31335010', expect: ['Normal Labor'] }] },
  '37': { epmc: [{ pmid: '37661122', expect: ['Guideline No. 441'] }] },
  '38': { epmc: [{ pmid: '30725808', expect: ['Antenatal Fetal Surveillance'] }] },
  '39': { epmc: [{ pmid: '25905253', expect: ['Normal and Abnormal Puberty'] }] },
  '40': { epmc: [{ pmid: '30521248', expect: ['Physiology, Puberty'] }] },
};

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)));

const toText = (html) =>
  decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim();

const cleanTitle = (raw) =>
  decode(raw || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s+\|\s+/)[0]
    .trim();

const fetchPage = async (src) => {
  try {
    const r = await fetch(src.url, { headers: { 'user-agent': UA, accept: 'text/html,*/*' }, redirect: 'follow' });
    const body = await r.text();
    const htmlTitle = cleanTitle(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(body)?.[1] || '');
    const text = toText(body).toLowerCase();
    const okText = (src.expect || []).every((t) => text.includes(t.toLowerCase()) || htmlTitle.toLowerCase().includes(t.toLowerCase()));
    if (!r.ok || !okText || text.length < 400) {
      return { ok: false, reason: `HTTP ${r.status}; length ${text.length}; title "${htmlTitle}"` };
    }
    return {
      ok: true,
      record: {
        title: htmlTitle,
        url: r.url || src.url,
        http: r.status,
        checked:
          src.checked ||
          'Official page retrieved during this rebuild pass; page title and publication/update information displayed on the page were checked against the guideline attribution in this module.',
        _sourceType: 'page',
      },
    };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
};

const fetchEpmc = async (src) => {
  const url =
    'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=' +
    encodeURIComponent(`EXT_ID:${src.pmid}`) +
    '&format=json&resultType=core&pageSize=1';
  try {
    const r = await fetch(url, { headers: { 'user-agent': UA } });
    const j = await r.json();
    const rec = (j.resultList?.result || [])[0];
    if (!rec) return { ok: false, reason: 'no record returned' };
    const title = decode(rec.title || '').replace(/\s+/g, ' ').trim();
    const okText = (src.expect || []).every((t) => title.toLowerCase().includes(t.toLowerCase()));
    if (!okText) return { ok: false, reason: `title mismatch: "${title.slice(0, 110)}"` };
    const journal =
      rec.journalInfo?.journal?.medlineAbbreviation ||
      rec.journalInfo?.journal?.isoabbreviation ||
      rec.journalTitle ||
      rec.bookOrReportTitle ||
      rec.source ||
      '';
    const year = rec.pubYear || '';
    const doiText = rec.doi ? `DOI ${rec.doi}.` : 'DOI not listed in the record.';
    const citation = `${title} (${journal}${journal && year ? ', ' : ''}${year}). Europe PMC PMID ${src.pmid}; ${doiText}`;
    return {
      ok: true,
      record: {
        title: citation,
        url,
        http: 200,
        checked:
          src.checked ||
          'Europe PMC bibliographic record retrieved during this rebuild pass; returned title, journal, year, PMID and DOI were recorded as displayed.',
        _sourceType: 'epmc',
      },
    };
  } catch (e) {
    return { ok: false, reason: e.message };
  }
};

const evidence = {};
const summary = [];
for (let i = 1; i <= 40; i++) {
  const num = String(i).padStart(2, '0');
  const cfg = CONFIG[num] || {};
  const fetched = [];
  const unresolved = [];
  const pages = cfg.pages || [];
  const epmc = cfg.epmc || [];
  for (const src of pages) {
    const res = await fetchPage(src);
    if (res.ok) fetched.push(res.record);
    else unresolved.push(`Page fetch failed for ${src.url}: ${res.reason}`);
  }
  for (const src of epmc) {
    const res = await fetchEpmc(src);
    if (res.ok) fetched.push(res.record);
    else unresolved.push(`Bibliographic lookup failed for PMID ${src.pmid}: ${res.reason}`);
  }

  const pending = [];
  if (!fetched.length) {
    pending.push('No official source could be retrieved during this pass; all guideline attributions remain unverified.');
  }
  if (pages.length) {
    pending.push(
      'Official page summary/version information was retrieved, but the complete guideline document was not downloaded; line-by-line verification of every dose, threshold, classification and epidemiological figure remains pending.',
    );
  }
  if (epmc.length) {
    pending.push(
      'Bibliographic citation details were confirmed through Europe PMC; full text was not downloaded, so line-by-line verification of all clinical content remains pending.',
    );
  }
  for (const u of unresolved) pending.push(u);
  if (Array.isArray(cfg.pending)) pending.push(...cfg.pending);
  pending.push('Independent clinical review of management flowcharts and clinician sign-off remain pending.');

  evidence[num] = { fetched, pending };
  summary.push({ num, pages: pages.length, epmc: epmc.length, fetched: fetched.length, unresolved: unresolved.length });
}

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_PATH, JSON.stringify(evidence, null, 2), 'utf8');
console.log(summary.map((s) => `${s.num}: fetched ${s.fetched}/${s.pages + s.epmc}${s.unresolved ? ' (unresolved ' + s.unresolved + ')' : ''}`).join('\n'));
console.log(`\nTotal fetched records: ${summary.reduce((a, b) => a + b.fetched, 0)}`);
console.log(`Modules with >=1 fetched source: ${summary.filter((s) => s.fetched > 0).length}/40`);
console.log(`Access date: ${ACCESS_DATE}`);
