// Builds per-module "Verified evidence synthesis" blocks from records that were
// actually retrieved by scripts/verify-sources.mjs and
// scripts/fetch-enhanced-evidence.mjs.
//
// Output: .work/verification/evidence-synthesis.json
// Usage: node scripts/build-evidence-synthesis.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const evidence = JSON.parse(readFileSync(join(root, '.work', 'verification', 'evidence.json'), 'utf8'));
const enhanced = JSON.parse(
  readFileSync(join(root, '.work', 'verification', 'enhanced-evidence.json'), 'utf8'),
);

const toAscii = (s) =>
  String(s)
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/[\u2022\u25CF\u25AA]/g, '-')
    .replace(/[\u00E9\u00E8\u00EA\u00EB]/g, (c) => ({ '\u00E9': 'e', '\u00E8': 'e', '\u00EA': 'e', '\u00EB': 'e' })[c])
    .replace(/[^\x09\x0A\x0D\x20-\x7E]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();

const cleanInline = (s) =>
  toAscii(s)
    .replace(/\s+/g, ' ')
    .replace(/\s*\(\s*\)/g, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();

// Cut width without silently dropping the rest of a sentence: if the cut lands
// on a true sentence end, keep it; if it lands on a semicolon or word boundary,
// append " ..." so readers know the quotation is partial.
const trimToSentence = (text, max = 620) => {
  const t = cleanInline(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  let bestEnd = -1;
  for (const m of cut.matchAll(/[.!?](?=\s|$)/g)) {
    const idx = m.index;
    const before = cut.slice(Math.max(0, idx - 12), idx + 1);
    if (/\b(?:No|Dr|Prof|Fig|vs|approx|al|etc|cf)\.$/i.test(before)) continue;
    if (/\b(?:e\.g|i\.e)\.$/i.test(before)) continue;
    bestEnd = idx;
  }
  if (bestEnd > max * 0.5) return cut.slice(0, bestEnd + 1).trim();
  const semi = Math.max(cut.lastIndexOf('; '), cut.lastIndexOf(': '));
  if (semi > max * 0.5) return cut.slice(0, semi + 1).trim() + ' ...';
  const sp = cut.lastIndexOf(' ');
  return cut.slice(0, sp > max * 0.4 ? sp : max).trim() + ' ...';
};

const splitSentences = (text) => {
  const clean = cleanInline(text);
  if (!clean) return [];
  // Protect common abbreviations before splitting on sentence ends.
  const guarded = clean
    .replace(/\b(e\.g|i\.e|vs|etc|approx|Fig|No|Dr|Prof|cf|et al|p\.a|U\/S)\./g, (m) => m.replace(/\./g, '\u0001'));
  return guarded
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\[])/)
    .map((s) => s.replace(/\u0001/g, '.').trim())
    .filter(Boolean);
};

// Some abstracts put a long numbered recommendation list inside one "sentence".
// Split such lists at "; (n)" so individual recommendations can be quoted.
const expandEnumerated = (sentence) => {
  if (sentence.length < 1200 || (sentence.match(/;\s*\(\d+\)/g) || []).length < 4) return [sentence];
  return sentence
    .split(/;\s*(?=\(\d+\))/)
    .map((p) => p.trim().replace(/;$/, '.').trim())
    .filter((p) => p.length > 40);
};

const isBoilerplate = (s) =>
  /^(?:Copyright|\u00a9|PMID|DOI:|Trial registration|Registration number|Funding:|Conflicts? of interest|This article is protected)/i.test(s) ||
  /^https?:\/\//i.test(s) ||
  /^\((?:c|C)\)\s/.test(s) ||
  s.length < 35;

const parseAbstract = (abstractText) => {
  const text = String(abstractText || '').replace(/\r\n/g, '\n');
  if (!text.trim()) return { sections: [], plain: '' };
  const sections = [];
  let cur = { heading: '', lines: [] };
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (/^##\s+/.test(t)) {
      if (cur.lines.join(' ').trim() || cur.heading) sections.push(cur);
      cur = { heading: t.replace(/^##\s+/, '').replace(/:$/, '').trim(), lines: [] };
    } else if (t) {
      cur.lines.push(t);
    }
  }
  if (cur.lines.join(' ').trim() || cur.heading) sections.push(cur);
  const merged = [];
  for (const s of sections) {
    const joined = s.lines.join(' ');
    if (s.heading) merged.push({ heading: s.heading, text: joined });
    else if (joined.trim()) merged.push({ heading: '', text: joined });
  }
  return { sections: merged, plain: merged.map((s) => s.text).join(' ') };
};

const scoreSentence = (s) => {
  let n = 0;
  if (/recommend|should|we recommend|screening|screen|cutoff|threshold|diagnos|treat|prevalence|incidence|mortality|affects|leading cause|defined as|objective|effective|reduc|risk/i.test(s)) n += 3;
  if (/\d/.test(s)) n += 2;
  if (/method|search|database|medline|embase/i.test(s)) n -= 2;
  // Long numbered recommendation lists make poor isolated quotations.
  const numberedMarkers = (s.match(/\(\d+\)/g) || []).length;
  if (numberedMarkers) n -= 2 * numberedMarkers;
  return n;
};

const pickAbstractPoints = (abstractText) => {
  const { sections, plain } = parseAbstract(abstractText);
  if (!plain.trim()) return [];
  const chosen = [];
  const meta = new Map();
  const keyOf = (s) => s.toLowerCase().slice(0, 80);
  const seen = new Set();
  const addSentences = (text, limit, preferImportant) => {
    const original = splitSentences(text)
      .flatMap(expandEnumerated)
      .filter((s) => !isBoilerplate(s) && s.split(/\s+/).length >= 6);
    let indexed = original.map((s, i) => ({ s, i }));
    if (preferImportant) {
      indexed = [...indexed].sort((a, b) => scoreSentence(b.s) - scoreSentence(a.s) || a.i - b.i);
    }
    for (const item of indexed) {
      const s = item.s;
      const key = keyOf(s);
      if (seen.has(key)) continue;
      const prev = item.i > 0 ? original[item.i - 1] : '';
      chosen.push(s);
      meta.set(key, { prevKey: prev ? keyOf(prev) : '' });
      seen.add(key);
      limit--;
      if (limit <= 0) break;
    }
  };
  const structured = sections.some((s) => s.heading && s.heading.trim());
  if (structured) {
    // 2 sentences from conclusions/interpretations/recommendations, then up to
    // 2 from results/benefits/outcomes, then fallback to objective/background.
    for (const s of sections) {
      if (/conclu|interpret|recommend|implication/i.test(s.heading) && chosen.length < 2) {
        addSentences(s.text, 2 - chosen.length, false);
      }
    }
    for (const s of sections) {
      if (chosen.length >= 4) break;
      if (/result|finding|outcome|benefit|harm|cost|main/i.test(s.heading)) {
        addSentences(s.text, 4 - chosen.length, true);
      }
    }
    if (chosen.length === 0) {
      for (const s of sections) {
        if (/objective|aim|purpose|background|summary|discussion/i.test(s.heading)) {
          addSentences(s.text, 2, false);
          if (chosen.length) break;
        }
      }
    }
    if (chosen.length === 0) addSentences(plain, 3, false);
  } else {
    const all = splitSentences(plain)
      .flatMap(expandEnumerated)
      .filter((s) => !isBoilerplate(s) && s.split(/\s+/).length >= 6);
    if (all.length <= 3) {
      all.forEach((s, i) => {
        const prev = i > 0 ? all[i - 1] : '';
        chosen.push(s);
        meta.set(keyOf(s), { prevKey: prev ? keyOf(prev) : '' });
      });
    } else {
      // Keep the opening background statements, then fill remaining slots with
      // the highest-scoring recommendations/results.
      const pickedIdx = new Set();
      for (let i = 0; i < Math.min(2, all.length) && pickedIdx.size < 4; i++) pickedIdx.add(i);
      const indexed = all.map((s, i) => ({ s, i, score: scoreSentence(s) }));
      const top = [...indexed]
        .filter((x) => !pickedIdx.has(x.i))
        .sort((a, b) => b.score - a.score || a.i - b.i);
      for (const t of top) {
        if (pickedIdx.size >= 4) break;
        pickedIdx.add(t.i);
      }
      for (const i of [...pickedIdx].sort((a, b) => a - b)) {
        const prev = i > 0 ? all[i - 1] : '';
        chosen.push(all[i]);
        meta.set(keyOf(all[i]), { prevKey: prev ? keyOf(prev) : '' });
      }
    }
  }
  // Cap total quoted text at sentence boundaries.
  const out = [];
  let total = 0;
  const wordSet = (t) =>
    new Set(
      t
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2),
    );
  const nearDup = (a, b) => {
    const A = wordSet(a);
    const B = wordSet(b);
    if (!A.size || !B.size) return false;
    let inter = 0;
    for (const w of A) if (B.has(w)) inter++;
    return inter / Math.min(A.size, B.size) > 0.62;
  };
  const pronounStart =
    /^(?:They|It|This|These|Those)\s+(?:is|are|was|were|can|could|should|has|have|had|also|will|would|may|might|include|includes|do|does|must|remains|represents?)\b/i;
  const kept = [];
  const keptKeys = new Set();
  for (const s of chosen) {
    const t = s.length > 620 ? trimToSentence(s, 560) : s;
    const key = keyOf(s);
    if (pronounStart.test(t)) {
      const p = meta.get(key)?.prevKey;
      if (!p || !keptKeys.has(p)) continue;
    }
    if (kept.some((k) => nearDup(k, t))) continue;
    if (out.length && total + t.length > 1500) break;
    kept.push(t);
    keptKeys.add(key);
    out.push(t);
    total += t.length;
  }
  return out;
};

const findLine = (text, re) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => re.test(l));

const dedupePoints = (points) => {
  const clean = [...new Set(points.map(cleanInline).filter(Boolean))];
  return clean.filter((p, i) => {
    const lp = p.toLowerCase();
    return !clean.some((q, j) => {
      if (i === j) return false;
      const lq = q.toLowerCase();
      if (lq === lp) return j < i;
      return lq.length > lp.length && lq.includes(lp);
    });
  });
};

const fixPageTypos = (s) =>
  s
    .replace(/\bate not covered\b/i, 'ate [sic] not covered')
    .replace(
      /published in 2016; reviewed in 2019 - no update required; reviewed in 2012 - no update required/i,
      'published in 2016; reviewed in 2019 - no update required; reviewed in 2012 [sic] - no update required',
    );

const takeSentences = (text, { max = 520, count = 2, total = 950 } = {}) => {
  const sents = splitSentences(text);
  const picked = [];
  let len = 0;
  for (const s of sents) {
    if (picked.length >= count) break;
    const t = s.length > max ? trimToSentence(s, max) : s;
    if (picked.length && len + t.length > total) break;
    picked.push(t);
    len += t.length;
  }
  return picked.join(' ');
};

const pickPagePoints = (url, page) => {
  const text = String(page?.text || '').replace(/\r\n/g, '\n');
  if (!text.trim()) return [];
  const host = new URL(url).hostname;
  if (host.includes('rcog.org.uk')) {
    const lines = text.split('\n').map((l) => l.trim());
    const points = [];
    const archivedIdx = lines.findIndex((l) => /has (?:now )?been archived/i.test(l));
    if (archivedIdx >= 0) {
      let extra = '';
      for (let i = archivedIdx + 1; i < Math.min(archivedIdx + 5, lines.length); i++) {
        if (/^Please see/i.test(lines[i])) {
          extra = ' ' + cleanInline(lines[i]);
          break;
        }
      }
      points.push(trimToSentence(lines[archivedIdx] + extra, 520));
    }
    // Update notice (e.g. "Update December 2025: ...").
    const updIdx = lines.findIndex((l) => l.length > 30 && /^Update\s+[A-Z][a-z]+\s+20\d\d\b/i.test(l));
    if (updIdx >= 0) {
      let upd = cleanInline(lines[updIdx]);
      if (upd.endsWith(':')) {
        // The notice continues in the following paragraph (for example RCOG GTG 34).
        for (let i = updIdx + 1; i < Math.min(updIdx + 5, lines.length); i++) {
          if (!lines[i]) continue;
          if (/^(?:Update|Version|Summary|Purpose|The first edition)/i.test(lines[i])) break;
          upd += ' ' + lines[i];
          if (/[.!?]"?$/.test(lines[i])) break;
        }
      } else if (/[-]\s*$/.test(upd)) {
        // Link text was split off the end of the notice; keep the first sentence only.
        upd = splitSentences(upd)[0] || upd.replace(/[-]\s*$/, '.').trim();
      } else if (/^Update\s+November\s+2026\b/i.test(upd)) {
        upd = splitSentences(upd).slice(0, 2).join(' ');
      }
      points.push(trimToSentence(fixPageTypos(upd), 700));
    }
    // Version / review statement.
    const edition = lines
      .filter((l) => l.length > 30)
      .find(
        (l) =>
          /edition of this guideline/i.test(l) ||
          /This page was last reviewed/i.test(l) ||
          /next review due/i.test(l),
      );
    if (edition) points.push(trimToSentence(fixPageTypos(edition), 700));
    const replaces = lines
      .filter((l) => l.length > 30)
      .find((l) => /This guideline replaces/i.test(l));
    if (replaces) points.push(trimToSentence(fixPageTypos(replaces), 520));
    // Purpose/summary statement if still short.
    if (points.length < 2) {
      const purpose = lines
        .filter((l) => l.length > 30)
        .find(
          (l) =>
            /^(?:The purpose of this guideline|This guideline aims|The aim of this guideline|Summary: This guideline|This guideline provides)/i.test(l),
        );
      if (purpose) points.push(fixPageTypos(takeSentences(purpose, { max: 520, count: 2, total: 950 })));
    }
    const bhiva = lines
      .filter((l) => l.length > 30)
      .find((l) => /BHIVA.*has produced a comprehensive guideline/i.test(l));
    if (bhiva) points.push(trimToSentence(fixPageTypos(bhiva), 420));
    // Add up to two informative content sentences from the guideline landing page
    // (for example a definition or a headline epidemiological statement).
    const reversed = lines.filter((l) => l.length > 30).reverse();
    const noisy =
      /received|honoraria|honorarium|advisory board|consultancy|speaker fee|speaker fees|grant|medicolegal|medico-legal|Trustee|trustees|patent|royalt|COVID disclaimer|infographic|bitesize|Access the|useful clinical algorithm|outside the remit|This page was last reviewed|GMC performance|expenses|payment for|member of Doctors|Vice Chair|Chair of/i;
    const informative = reversed.filter(
      (l) => l.length >= 70 && !noisy.test(l) && !points.some((p) => p.startsWith(l.slice(0, 60))),
    );
    const defined = informative.filter((l) =>
      /(?:^Summary:|is defined as|defined as the|has been defined|is a complication|is recognised as|is a chronic condition|is defined as irregular|is defined as the descent|is defined as a vaginal|occurs in 3|breech presentation, which|placenta praevia and placenta accreta spectrum are associated|the reported rate of|pms encompasses|ovarian cysts are diagnosed|endometrial hyperplasia is defined|breast cancer is the most common|the most common presentation of endometrial hyperplasia|women with more severe ohss|gbs is present in the bowel flora|in 2015, the incidence of eogbs|obesity is becoming increasingly|for postmenopausal women, unilateral, unilocular simple ovarian cysts)/i.test(l),
    );
    for (const l of defined.slice(0, 3)) {
      points.push(fixPageTypos(trimToSentence(l, 650)));
    }
    return dedupePoints(points).slice(0, 5);
  }

  if (url.includes('cdc.gov/std/treatment-guidelines/syphilis-pregnancy')) {
    const candidates = [
      /^All women should be screened serologically/i,
      /^Penicillin G is the only known effective antimicrobial/i,
      /second dose of benzathine penicillin G 2\.4 million units/i,
      /^Missed doses >9 days/i,
    ];
    const out = [];
    for (const re of candidates) {
      const line = text
        .split('\n')
        .map((l) => l.trim())
        .find((l) => re.test(l));
      if (!line) continue;
      const sents = splitSentences(line);
      if (re.source.includes('All women')) out.push(sents.slice(0, 2).join(' '));
      else if (re.source.includes('second dose')) {
        const hit = sents.find((s) => /second dose of benzathine penicillin G 2\.4 million units/i.test(s));
        if (hit) out.push(hit);
      } else if (re.source.includes('Missed doses')) out.push(sents[0]);
      else out.push(sents[0]);
    }
    return dedupePoints(out).slice(0, 3);
  }

  if (url.includes('cdc.gov/hepatitis-b')) {
    const candidates = [
      /^Infants with HBV infection have about a 90% chance/i,
      /^The most common cause of perinatal HBV infection/i,
      /^Clinicians should screen all pregnant patients for HBsAg/i,
      /^All pregnant patients who are HBsAg-positive should be tested for HBV DNA/i,
      /AASLD suggests maternal antiviral therapy/i,
      /^All infants born to people who are HBsAg-positive should receive HepB vaccine and HBIG within 12 hours/i,
    ];
    const out = [];
    for (const re of candidates) {
      const line = text
        .split('\n')
        .map((l) => l.trim())
        .find((l) => re.test(l));
      if (!line) continue;
      const sents = splitSentences(line);
      if (re.source.includes('most common cause')) out.push(sents[0]);
      else if (re.source.includes('AASLD')) out.push(line);
      else out.push(sents[0]);
    }
    return dedupePoints(out).slice(0, 5);
  }

  if (url.includes('who.int/publications/i/item/who-wer9750')) {
    const line = findLine(text, /^This document replaces the 2017 WHO position paper/i);
    const out = [];
    if (line) out.push(trimToSentence(line, 420));
    return out;
  }

  if (url.includes('who.int/teams/immunization-vaccines-and-biologicals/diseases/human-papillomavirus')) {
    const out = [];
    const target = findLine(text, /^The primary target group for HPV vaccination/i);
    if (target) out.push(trimToSentence(target, 420));
    const sage = findLine(text, /^In October 2026, SAGE reviewed further evidence/i);
    if (sage) out.push(trimToSentence(sage, 520));
    return out;
  }

  // Generic fallback: take up to two informative sentences.
  const longLines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 100 && !/skip|menu|cookie|privacy/i.test(l));
  const out = [];
  for (const l of longLines.slice(0, 2)) out.push(takeSentences(l, { max: 420, count: 2, total: 800 }));
  return out;
};

const sourceLabel = (s, idx) => {
  if (s._sourceType === 'epmc') {
    const m = /PMID\s+(\d+)/i.exec(s.title || '');
    return `Europe PMC${m ? ' PMID ' + m[1] : ''} (source ${idx + 1})`;
  }
  try {
    const host = new URL(s.url).hostname.replace(/^www\./, '');
    const m = /Green-top Guideline No\.\s*[\w]+/i.exec(s.title || '');
    return `${host}${m ? ' - ' + m[0] : ''} page (source ${idx + 1})`;
  } catch {
    return `Retrieved page (source ${idx + 1})`;
  }
};

const synthesis = {};
const stats = [];
const warnings = [];
for (const num of Object.keys(evidence).sort()) {
  const sources = evidence[num].fetched || [];
  const entries = [];
  sources.forEach((s, idx) => {
    let points = [];
    if (s._sourceType === 'epmc') {
      const m = /PMID\s+(\d+)/i.exec(s.title || '') || /EXT_ID%3A(\d+)/.exec(s.url || '');
      const pmid = m ? m[1] : '';
      const rec = enhanced.epmc?.[pmid];
      if (rec?.abstractText) {
        points = pickAbstractPoints(rec.abstractText);
      } else {
        if (pmid) warnings.push(`${num}: no abstract for PMID ${pmid}`);
        // Keep a clearly-labelled bibliographic note if no abstract was indexed.
        if (rec) {
          points = [
            `Bibliographic record retrieved (${rec.journal || 'journal not stated'}${rec.year ? ', ' + rec.year : ''}${rec.doi ? '; DOI ' + rec.doi : ''}${rec.pmid ? '; PMID ' + rec.pmid : ''}); no abstract is indexed in the retrieved Europe PMC record.`,
          ];
        }
      }
    } else if (s._sourceType === 'page') {
      const rec = enhanced.pages?.[s.url];
      if (rec) {
        points = pickPagePoints(s.url, rec);
        if (!points.length) warnings.push(`${num}: no extractable page statement at ${s.url}`);
      } else {
        warnings.push(`${num}: page snapshot missing for ${s.url}`);
      }
    }
    if (points.length) {
      entries.push({
        sourceNumber: idx + 1,
        label: sourceLabel(s, idx),
        url: s.url,
        points,
      });
    }
  });
  // Module-level access date: enhanced retrieval date, fallback to original date.
  synthesis[num] = {
    accessNote:
      'Original source list retrieved 2026-12-24; abstract/page-level content below retrieved 2026-12-25.',
    entries,
  };
  stats.push({ num, sources: sources.length, entries: entries.length, points: entries.reduce((n, e) => n + e.points.length, 0) });
}

const totalPoints = stats.reduce((n, s) => n + s.points, 0);
writeFileSync(
  join(root, '.work', 'verification', 'evidence-synthesis.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), synthesis }, null, 2),
  'utf8',
);
console.log('modules', stats.length, 'modulesWithPoints', stats.filter((s) => s.points > 0).length, 'totalPoints', totalPoints);
for (const s of stats) {
  if (s.points === 0) console.log('NO POINTS', s.num, 'sources', s.sources);
}
console.log('warnings:', warnings.length);
for (const w of warnings.slice(0, 20)) console.log(' ', w);
