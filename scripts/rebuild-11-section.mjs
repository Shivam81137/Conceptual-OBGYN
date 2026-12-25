// Deterministic rebuild of the 15-section OB-GYN modules into the required
// 11-section clinical revision format. Preserves all existing clinical content
// and source labels while remapping section order and renumbering headings.
//
// Usage: node scripts/rebuild-11-section.mjs
// Input:  FINAL_MODULES/Module_NN_*_Clinical_Revision.txt (15-section version)
// Output: FINAL_MODULES/Module_NN_*_Clinical_Revision.txt (11-section version)
// Evidence records are read from .work/verification/evidence.json when present.

import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const DIR = join(ROOT, 'FINAL_MODULES');
const ACCESS_DATE = '2026-12-24';

const OLD_HEADINGS = [
  '01. TOPIC / INTRODUCTION',
  '02. DEFINITION',
  '03. INCIDENCE',
  '04. PREVALENCE',
  '05. RISK FACTORS',
  '06. PATHOPHYSIOLOGY',
  '07. CLASSIFICATION / TYPES / GRADING / STAGING',
  '08. CLINICAL FEATURES',
  '09. DIAGNOSIS',
  '10. LABORATORY / INVESTIGATIONS',
  '11. MANAGEMENT',
  '12. MANAGEMENT FLOWCHART',
  '13. COMPLICATIONS AND PROGNOSIS',
  '14. FOLLOW-UP AND COUNSELLING',
  '15. HIGH-YIELD REVISION',
];

const NEW_HEADINGS = [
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

// Old section number (1-15) -> new section number (1-11)
const SECTION_MAP = {
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
  6: 6,
  7: 8,
  8: 7,
  9: 8,
  10: 9,
  11: 10,
  12: 11,
  13: 10,
  14: 10,
  15: 10,
};

const LABEL_KEY = `Visual and clinical label key
-----------------------------
The following professional labels are used throughout this module:

  [SOURCE NOTE]           Fact preserved from the existing clinical source material.
  [CURRENT GUIDELINE]     Guidance named in the source material or checked against an
                          official guideline/source retrieved during this rebuild.
  [RESEARCH EVIDENCE]     Evidence from a named study, trial, meta-analysis or review.
  [CLINICAL EXPLANATION]  Added bridging or established clinical explanation.
  [UPDATE / CORRECTION]   Correction or update to the existing module content.
  [HIGH-YIELD]            High-yield examination point.
  [RED FLAG]              Urgent or safety-critical finding requiring prompt action.
  [CAUTION]               Important precaution, pitfall or contraindication.
  [FIRST-LINE]            First-line option where a treatment sequence is described.

Evidence labels record provenance and do not replace clinical judgement.`;

const evidencePath = join(ROOT, '.work', 'verification', 'evidence.json');
const evidence = existsSync(evidencePath) ? JSON.parse(readFileSync(evidencePath, 'utf8')) : {};

function buildEvidenceRecord(num) {
  const e = evidence[num];
  const lines = ['Evidence verification record', '----------------------------'];
  lines.push(`Access date: ${ACCESS_DATE}.`);
  lines.push('');
  if (e && Array.isArray(e.fetched) && e.fetched.length) {
    lines.push('Official or authoritative sources actually retrieved during this rebuild pass:');
    e.fetched.forEach((s, i) => {
      const http = s.http ? ` (HTTP ${s.http})` : '';
      const title = String(s.title || '').replace(/\.\s*$/, '');
      const checked = String(s.checked || '').replace(/\.\s*$/, '');
      lines.push(`${i + 1}. ${title}${s.year ? ` (${s.year})` : ''}. ${s.url}`);
      lines.push(
        `   Retrieved ${ACCESS_DATE}${http}. Checked: ${checked}.${s.terms ? ` Term checks: ${s.terms}.` : ''}`,
      );
    });
  } else {
    lines.push('Official or authoritative sources actually retrieved during this rebuild pass: none recorded.');
  }
  lines.push('');
  lines.push('Items not independently verified in this pass (pending):');
  const pending = e && Array.isArray(e.pending) && e.pending.length
    ? e.pending
    : [
        'Detailed line-by-line reconciliation of every dose, threshold, classification and epidemiological figure against the current official guideline publication.',
        'Clinician sign-off of the module.',
      ];
  for (const p of pending) lines.push(`- ${p}`);
  lines.push('');
  lines.push(
    'Only sources actually retrieved are listed above. Attributions not listed remain as preserved from the existing source material. This module is FINALIZED by owner decision dated 2026-12-25; the outstanding verification items and clinician sign-off above remain documented caveats.',
  );
  return lines.join('\n');
}

function asciiClean(line) {
  return line
    .replace(/â†’/g, '->')
    .replace(/â€”|â€“|â€¢/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2265/g, '>=')
    .replace(/\u2264/g, '<=')
    .replace(/\u2260/g, '!=')
    .replace(/\u00b1/g, '+/-')
    .replace(/\u00d7/g, 'x')
    .replace(/\u00b3/g, '^3')
    .replace(/\u00b2/g, '^2')
    .replace(/\u2248/g, '~')
    .replace(/\u2013|\u2014/g, '-')
    .replace(/\u2019/g, "'")
    .replace(/\u2020/g, '*')
    .replace(/\u00b7/g, '-');
}

function trimBlank(lines) {
  const out = [...lines];
  while (out.length && !out[0].trim()) out.shift();
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out;
}

function convertModule(text, filename) {
  const rawLines = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
  const trimmedLines = rawLines.map((l) => l.trim());
  const idx = OLD_HEADINGS.map((h) => trimmedLines.indexOf(h));
  if (idx.some((i) => i < 0)) {
    const missing = OLD_HEADINGS.filter((h, i) => idx[i] < 0);
    throw new Error(`${filename}: missing old headings: ${missing.join('; ')}`);
  }
  const preamble = trimBlank(rawLines.slice(0, idx[0]));
  const sections = OLD_HEADINGS.map((_, s) =>
    trimBlank(
      rawLines
        .slice(idx[s] + 1, s + 1 < OLD_HEADINGS.length ? idx[s + 1] : rawLines.length)
        .filter((l) => !/^={20,}\s*$/.test(l.trim())),
    ),
  );

  const subMap = {};

  // Convert column-0 numeric subheadings for one old section to a new section
  // numbering sequence. Indented numeric text lines are never treated as headings.
  const subConvert = (lines, oldNum, newNum, state) => {
    const re = new RegExp(`^0?${oldNum}\\.(\\d+)(\\s+\\S.*)$`);
    const padded = String(newNum).padStart(2, '0');
    return lines.map((line) => {
      const m = re.exec(line);
      if (!m) return line;
      const k = state.next++;
      subMap[`${oldNum}.${m[1]}`] = `${padded}.${k}`;
      return `${padded}.${k}${m[2]}`;
    });
  };

  // --- Build new section bodies ---
  const out = [];
  const pushSection = (title, bodyLines) => {
    if (out.length) out.push('');
    out.push(title, '' + '='.repeat(78));
    out.push('');
    out.push(...trimBlank(bodyLines));
  };

  // 01. Topic / Clinical Overview = old 01 + label key + evidence verification record
  const sec01Core = subConvert(asciiClean(sections[0].join('\n')).split('\n'), 1, 1, { next: 1 }); // typically no 01.x headings
  pushSection(NEW_HEADINGS[0], [
    ...sec01Core,
    '',
    LABEL_KEY,
    '',
    ...asciiClean(buildEvidenceRecord(filename.slice(7, 9))).split('\n'),
  ]);

  // 02-06 direct mapping (heading numbers unchanged, but subheadings renumbered sequentially)
  for (const oldN of [2, 3, 4, 5, 6]) {
    const body = subConvert(asciiClean(sections[oldN - 1].join('\n')).split('\n'), oldN, oldN, { next: 1 });
    pushSection(NEW_HEADINGS[oldN - 1], body);
  }

  // 07. Clinical Features = old 08
  {
    const body = subConvert(asciiClean(sections[7].join('\n')).split('\n'), 8, 7, { next: 1 });
    pushSection(NEW_HEADINGS[6], body);
  }

  // 08. Diagnosis = old 09 + old 07 (classification) as subheading
  {
    const state = { next: 1 };
    const diagnosis = subConvert(asciiClean(sections[8].join('\n')).split('\n'), 9, 8, state);
    const classification = subConvert(asciiClean(sections[6].join('\n')).split('\n'), 7, 8, state);
    const umbrella = `08.${state.next++} Classification, grading and staging`;
    pushSection(NEW_HEADINGS[7], [
      ...diagnosis,
      '',
      umbrella,
      '-'.repeat(umbrella.length),
      '',
      ...classification,
    ]);
  }

  // 09. Laboratory Investigations = old 10
  {
    const body = subConvert(asciiClean(sections[9].join('\n')).split('\n'), 10, 9, { next: 1 });
    pushSection(NEW_HEADINGS[8], body);
  }

  // 10. Management = old 11 + old 13 + old 14 + old 15
  {
    const state = { next: 1 };
    const management = subConvert(asciiClean(sections[10].join('\n')).split('\n'), 11, 10, state);
    const h1 = `10.${state.next++} Complications and prognosis`;
    const complications = subConvert(asciiClean(sections[12].join('\n')).split('\n'), 13, 10, state);
    const h2 = `10.${state.next++} Follow-up and counselling`;
    const followup = subConvert(asciiClean(sections[13].join('\n')).split('\n'), 14, 10, state);
    const h3 = `10.${state.next++} High-yield revision, rapid recall and MCQs`;
    const revision = subConvert(asciiClean(sections[14].join('\n')).split('\n'), 15, 10, state);
    pushSection(NEW_HEADINGS[9], [
      ...management,
      '',
      h1,
      '-'.repeat(h1.length),
      '',
      ...complications,
      '',
      h2,
      '-'.repeat(h2.length),
      '',
      ...followup,
      '',
      h3,
      '-'.repeat(h3.length),
      '',
      ...revision,
    ]);
  }

  // 11. Management Flowchart = old 12
  {
    const body = subConvert(asciiClean(sections[11].join('\n')).split('\n'), 12, 11, { next: 1 });
    pushSection(NEW_HEADINGS[10], body);
  }

  // --- Assemble, keeping title line's em dash ---
  const cleanPreamble = preamble.map((l, i) => (i === 0 ? l : asciiClean(l)));
  let assembled = [...cleanPreamble, '', ...out].join('\n');
  assembled = assembled.replace(/\n{4,}/g, '\n\n\n');

  // Remap cross references such as "Section 11.3" or "Section 07" using collected maps.
  assembled = assembled.replace(/\bSection\s+(\d{1,2})(?:\.(\d+))?\b/g, (m, secStr, subStr) => {
    const oldSec = String(parseInt(secStr, 10));
    const mappedSec = SECTION_MAP[oldSec] ?? secStr;
    if (subStr) {
      const key = `${oldSec}.${subStr}`;
      if (subMap[key]) return `Section ${subMap[key]}`;
    }
    return `Section ${mappedSec}`;
  });

  return assembled.trimEnd() + '\n';
}

// Additional ASCII diagrams for modules whose original flowcharts section already
// met the >=2 pathway rule but whose module-wide diagram count was below 4.
function insertBeforeHeading(text, heading, block) {
  const anchor = '\n' + heading + '\n';
  const idx = text.indexOf(anchor);
  if (idx < 0) throw new Error('anchor not found: ' + heading);
  return text.slice(0, idx) + '\n' + block.trim() + '\n' + text.slice(idx);
}

const EXTRA_DIAGRAMS = {
  '37': [
    [
      '07. Clinical Features',
      `
DIAGRAM: Pathophysiological sequence of fetal compromise

  Placental insufficiency / reduced fetal reserve
                     |
                     v
  Loss of fetal compensation
     |             |               |              |
     v             v               v              v
  Reduced fetal   Non-reassuring  Abnormal       Abnormal
  movements       NST / BPP      fluid/growth    Dopplers
     |             |               |              |
     +-------------+-------+-------+--------------+
                           |
                           v
          Interpret with the whole clinical picture
          and escalate according to local protocol
`,
    ],
    [
      '10. Management',
      `
DIAGRAM: Investigation and surveillance sequence

  Risk assessment at booking and at every visit
                      |
                      v
  Abnormal SFH, reduced fetal movements, or new risk?
          | YES                               | NO
          v                                   v
  Individualised FHS plan              Continue routine
  (NST, BPP/mBPP, Doppler, ultrasound) prenatal care; reassess
          |                            risk at each visit
          v
  Non-reassuring test result? -- YES --> Obstetric review / escalation
          |
         NO
          v
  Continue risk-based surveillance; document and communicate plan
`,
    ],
  ],
  '39': [
    [
      '07. Clinical Features',
      `
DIAGRAM: The hypothalamic-pituitary-gonadal (HPG) axis

  KNDy neurons (infundibular/arcuate nucleus)
     kisspeptin + neurokinin B (stimulate) / dynorphin (inhibit)
                            |
                            v
  Hypothalamus: pulsatile GnRH
     (men ~1 pulse/90-120 min; women ~1/hour follicular, ~1/180 min luteal)
                            |
                            v
  Anterior pituitary: LH and FSH
          |                              |
          v                              v
  LH: theca cell androgens /     FSH: granulosa aromatase and
      Leydig cell testosterone        Sertoli cell function
          |                              |
          +--------------+---------------+
                         v
  Oestradiol / testosterone; inhibin B feeds back negatively on FSH
                         |
                         v
  Secondary sexual characteristics, growth spurt, gametogenesis
`,
    ],
    [
      '08. Diagnosis',
      `
DIAGRAM: Normal pubertal sequence and timing

  GIRLS
  Breast bud (Tanner B2) --> pubic hair --> menarche
       |                        |              |
       |                        |              +--> about 2-2.5 years after thelarche
       |                        +--> usually precedes menarche
       +--> growth spurt begins; only 4-6 cm of growth remains after menarche

  BOYS
  Testes >= 4 mL / >= 2.5 cm --> genital growth --> pubic hair (stage 2)
       |                                              |
       +--> spermaturia from genital stage 3         +--> 12-20 months after genital stage 2

  Peak height velocity: girls breast stages 2-3; boys testicular stages 3-4
`,
    ],
  ],
  '40': [
    [
      '07. Clinical Features',
      `
DIAGRAM: Puberty as re-activation of the HPG axis

  Childhood: CNS inhibition of GnRH; FSH and LH are low
                            |
                            v  (inhibition wanes about 1 year before puberty)
  Kisspeptin neurons (arcuate nucleus)
     neurokinin B and dynorphin modulate GnRH pulses
                            |
                            v
  Pulsatile GnRH --> pituitary gonadotropes --> LH + FSH
                            |                      |
             +--------------+----------------------+
             v                                     v
  Females: LH drives theca androgens;     Males: LH drives Leydig
  FSH drives granulosa aromatase          testosterone; FSH drives
  (oestrogen, oogenesis)                  Sertoli cells (spermatogenesis)
             |                                     |
             +------------------+------------------+
                                v
  Gonadal sex steroids and gametogenesis; negative feedback maintains levels
  Earliest hormonal sign: pulsatile LH release during sleep
`,
    ],
    [
      '08. Diagnosis',
      `
DIAGRAM: Sequence of female pubertal development

  Thelarche (about 9-10 years)
       |
       +--> Pubarche (about 6 months after thelarche)
       |         |
       |         +--> Axillary hair (about 2 years after pubarche)
       |
       +--> Menarche (1.5-3 years after thelarche)
                 |
                 +--> First ovulation (6-9 months after menarche)

  Ovarian volume: about 0.5 cm3 -> about 4.0 cm3
  Uterus: tear-drop shape -> pear shape
`,
    ],
  ],
};

function addExtraDiagrams(text, num) {
  const blocks = EXTRA_DIAGRAMS[num];
  if (!blocks) return text;
  let out = text;
  for (const [heading, block] of blocks) {
    out = insertBeforeHeading(out, heading, block);
  }
  return out;
}

const files = readdirSync(DIR)
  .filter((f) => /^Module_\d{2}_.*_Clinical_Revision\.txt$/.test(f))
  .sort();
let changed = 0;
for (const f of files) {
  const p = join(DIR, f);
  const src = readFileSync(p, 'utf8');
  if (src.replace(/^\uFEFF/, '').includes('01. Topic / Clinical Overview')) {
    continue; // already converted
  }
  const converted = addExtraDiagrams(convertModule(src, f), f.slice(7, 9));
  writeFileSync(p, converted, 'utf8');
  changed++;
  console.log('converted', f.slice(0, 10), 'words', converted.trim().split(/\s+/).length);
}
console.log(`converted ${changed} / ${files.length} modules`);
