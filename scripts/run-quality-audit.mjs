import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const validationPath = join(root, '.work', 'validation-summary.json');
const validation = JSON.parse(readFileSync(validationPath, 'utf8'));
const rows = validation.rows;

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

const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/u;

const countDiagramBlocks = (text) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let blocks = 0;
  let inFence = false;
  let fenceHasConnector = false;
  let inBlock = false;
  let blockHasConnector = false;
  let blockLines = 0;
  const flush = () => {
    if (inBlock && blockLines >= 3 && blockHasConnector) blocks++;
    inBlock = false;
    blockHasConnector = false;
    blockLines = 0;
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      if (inFence) {
        if (fenceHasConnector) blocks++;
        inFence = false;
        fenceHasConnector = false;
      } else {
        inFence = true;
        fenceHasConnector = false;
      }
      continue;
    }
    if (inFence) {
      if (/-->|->|=>|^\s*v\s*$|\|/.test(line)) fenceHasConnector = true;
      continue;
    }
    const isArt =
      /[+][-]{2,}[+]/.test(line) ||
      /-->|->|=>/.test(line) ||
      /^\s*\|\s*/.test(line) ||
      /^\s*v\s*$/.test(line) ||
      /^\s*\[.*\]\s*$/.test(line);
    const isConnector = /-->|->|=>|^\s*v\s*$/.test(line);
    if (!trimmed) {
      flush();
      continue;
    }
    if (isArt) {
      if (!inBlock) {
        inBlock = true;
        blockLines = 0;
        blockHasConnector = false;
      }
      blockLines++;
      if (isConnector) blockHasConnector = true;
    } else {
      flush();
    }
  }
  flush();
  return blocks;
};

const countPathways = (flowText) => {
  const lines = flowText.replace(/\r\n/g, '\n').split('\n');
  const labelLines = lines.filter((l) =>
    /^\s*\[?(?:FLOWCHART|PATHWAY|CHART|DIAGRAM|ALGORITHM|FIGURE)\s+[0-9A-Z]/i.test(l.trim()),
  ).length;
  const numberedSubs = lines.filter((l) => /^11\.\d+\s+\S/.test(l.trim())).length;
  return Math.max(labelLines, numberedSubs);
};

const PROHIBITED = ['Source Scope', 'Target Track', 'References and Source Notes'];

const ITEMS = [
  ['01', 'FILE_NAME_EXACT', 'Required module filename exists and matches registry number/title'],
  ['02', 'UTF8_CLEAN', 'UTF-8 text readable with no replacement characters or NUL bytes'],
  ['03', 'TITLE_NUMBER_TOPIC', 'Document opens with MODULE NN — exact registry topic title'],
  ['04', 'ALL_11_SECTIONS', 'All 11 required numbered section headings are present'],
  ['05', 'SECTION_ORDER', 'All 11 headings occur in the exact required sequence'],
  ['06', 'NO_PROHIBITED_TITLES', 'No prohibited section titles appear as headings'],
  ['07', 'NO_PLACEHOLDERS_OR_AI_META', 'No unfinished markers, placeholders, emoji or AI meta-commentary'],
  ['08', 'MINIMUM_WORD_COUNT', 'Substantive standalone document length (>=2,500 words)'],
  ['09', 'SEC01_TOPIC_INTRO_OBJECTIVES_SOURCING', 'Section 01 states topic, relevance, objectives and evidence/sourcing'],
  ['10', 'SEC02_DEFINITION_CRITERIA', 'Section 02 gives accepted/diagnostic definition and distinctions'],
  ['11', 'SEC03_SEC04_INCIDENCE_PREVALENCE_SEPARATE', 'Incidence and prevalence are separate sections with data-limitation statements'],
  ['12', 'SEC05_RISK_FACTORS', 'Section 05 covers risk factors or states source limitations'],
  ['13', 'SEC06_PATHOPHYSIOLOGY', 'Section 06 explains mechanism/pathophysiology'],
  ['14', 'SEC08_CLASSIFICATION_GRADING_STAGING', 'Section 08 preserves classification, grading, staging or clinical categories'],
  ['15', 'SEC07_CLINICAL_FEATURES', 'Section 07 covers symptoms, signs and clinical presentations'],
  ['16', 'SEC08_DIAGNOSIS_DIFFERENTIAL', 'Section 08 gives diagnostic approach, criteria and differential/pitfalls'],
  ['17', 'SEC09_INVESTIGATIONS', 'Section 09 gives laboratory, imaging, histology or other investigations'],
  ['18', 'SEC10_MANAGEMENT', 'Section 10 gives management options, treatment details and escalation'],
  ['19', 'SEC11_ASCII_FLOWCHART', 'Section 11 contains >=2 distinctive ASCII box-and-connector flowcharts and the module has >=4 diagrams'],
  ['20', 'SEC11_DECISION_BRANCHES', 'Section 11 contains decision nodes/branching logic consistent with management'],
  ['21', 'SEC10_COMPLICATIONS_PROGNOSIS', 'Section 10 covers complications and prognosis/outcomes'],
  ['22', 'SEC10_FOLLOW_UP_COUNSELLING', 'Section 10 covers follow-up, monitoring and counselling'],
  ['23', 'SEC10_HIGH_YIELD_REVISION', 'Section 10 consolidates numerical high-yield revision and rapid-recall material'],
  ['24', 'SOURCE_ATTRIBUTION_EVIDENCE_LABELS_NUMERIC_RETENTION', 'Source attribution, evidence labels and >=75% clinical numerical-token retention'],
  ['25', 'LIVE_GUIDELINE_VERSION_VERIFICATION', 'Guideline edition/version independently verified against official publication'],
  ['26', 'CLASSIFICATION_STAGING_VERIFICATION', 'Classifications/staging/grading independently verified against official source'],
  ['27', 'DRUG_DOSE_ROUTE_FREQUENCY_VERIFICATION', 'Drug doses/routes/frequencies independently verified against official formulary/guideline'],
  ['28', 'EPIDEMIOLOGY_FIGURE_VERIFICATION', 'Incidence/prevalence figures verified against official epidemiological source or limitation confirmed'],
  ['29', 'FLOWCHART_CLINICAL_REVIEW', 'Management flowchart clinically reviewed against current guideline'],
  ['30', 'CLINICIAN_SIGN_OFF_FINALIZATION_GATE', 'Clinician sign-off recorded before FINALIZED status'],
];

const AUTOMATED_ITEM_COUNT = 24;

const normalise = (text) => text.replace(/\r\n/g, '\n');

const extractSections = (text) => {
  const positions = HEADINGS.map((h) => {
    const re = new RegExp(
      `^\\s*(?:={2,}\\s*)?${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s*=*)?\\s*$`,
      'm',
    );
    const match = re.exec(text);
    return match ? match.index : -1;
  });
  const sections = HEADINGS.map((_, i) => {
    if (positions[i] === -1) return '';
    const start = positions[i];
    const next = positions.slice(i + 1).find((p) => p > start);
    const end = next === undefined ? text.length : next;
    return text.slice(start, end);
  });
  return { positions, sections };
};

const numericTokens = (text) =>
  new Set(
    (text.replace(/,/g, '').match(/\b\d+(?:\.\d+)?%?/g) || [])
      .map((x) => x.replace(/%$/, ''))
      .filter((x) => !['00', '2026', '00.000'].includes(x)),
  );

const auditRow = (row) => {
  const checks = [];
  const text = row.exists ? normalise(readFileSync(row.path, 'utf8')) : '';
  const { positions, sections } = extractSections(text);
  const firstLines = text.split('\n').slice(0, 8).join('\n');
  const topLevelHeadings = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^\d{2}\.\s+/.test(l));

  const prohibitedFound = PROHIBITED.filter((p) =>
    topLevelHeadings.some((l) =>
      new RegExp(`^${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i').test(
        l.replace(/^\d{2}\.\s+/, '').trim(),
      ),
    ),
  );

  const sourceFile = readdirSync(join(root, '.work', 'source-dumps')).find((f) =>
    f.startsWith(`${row.num}_`),
  );
  const sourceText = sourceFile
    ? readFileSync(join(root, '.work', 'source-dumps', sourceFile), 'utf8')
        .split('=== MCQs ===')[0]
    : '';
  const sourceNums = numericTokens(sourceText);
  const finalNums = numericTokens(text);
  const missingNums = [...sourceNums].filter((x) => !finalNums.has(x));
  const retention = sourceNums.size
    ? (sourceNums.size - missingNums.length) / sourceNums.size
    : 1;

  const flow = sections[10] || '';
  const hasFlowBox = /[+][-]{2,}[+]/.test(flow) || /^\s*\[.*\]\s*$/m.test(flow) || /```/.test(flow);
  const hasFlowConnector = /-->|->|=>/.test(flow) || /^\s*v\s*$/m.test(flow);
  const hasDecision =
    /\?/.test(flow) || /\bYES\b/i.test(flow) || /\bNO\b/i.test(flow) || /\|.*\|.*(YES|NO)/i.test(flow);
  const diagramBlocks = countDiagramBlocks(text);
  const pathwayCount = countPathways(flow);
  const noEmoji = !EMOJI_RE.test(text);

  const pass = [
    row.exists,
    row.exists && !text.includes('\uFFFD') && !text.includes('\u0000'),
    row.exists && firstLines.includes(`MODULE ${row.num} — ${row.title}`),
    positions.every((p) => p >= 0),
    positions.every((p, i) => i === 0 || (p >= 0 && p > positions[i - 1])),
    row.exists && prohibitedFound.length === 0,
    row.exists &&
      noEmoji &&
      !/\[CONTINUE\]|\bTODO\b|\bTBD\b|\bPLACEHOLDER\b|lorem ipsum|as an AI|ChatGPT|language model/i.test(text),
    row.words >= 2500,
    sections[0].length >= 250 &&
      /specialt|relevan|introduction|clinical overview/i.test(sections[0]) &&
      /objective/i.test(sections[0]) &&
      /source|evidence/i.test(sections[0]) &&
      text.includes('[SOURCE NOTE]') &&
      text.includes('Visual and clinical label key') &&
      text.includes('Evidence verification record'),
    sections[1].length >= 200 && /definition|defined|criteria/i.test(sections[1]),
    sections[2].length >= 120 &&
      /incidence/i.test(sections[2]) &&
      sections[3].length >= 120 &&
      /prevalence/i.test(sections[3]),
    sections[4].length >= 200 && /risk|protective|factor/i.test(sections[4]),
    sections[5].length >= 250 && /pathophys|mechanis|pathogen|aetiolog|etiology/i.test(sections[5]),
    sections[7].length >= 500 &&
      /classification, grading and staging/i.test(sections[7]) &&
      /classif|stage|grade|type|category/i.test(sections[7]),
    sections[6].length >= 250 && /symptom|sign|present|feature/i.test(sections[6]),
    sections[7].length >= 300 && /diagnos|differential/i.test(sections[7]),
    sections[8].length >= 300 && /investigat|test|imagin|ultrasound|histolog|laborator|screen/i.test(sections[8]),
    sections[9].length >= 500 && /management|treat|therap|surg|medical|conservative/i.test(sections[9]),
    sections[10].length >= 300 && hasFlowBox && hasFlowConnector && pathwayCount >= 2 && diagramBlocks >= 4,
    sections[10].length >= 300 && hasDecision,
    sections[9].length >= 500 && /complication|prognos|outcome|sequelae/i.test(sections[9]),
    sections[9].length >= 500 && /follow|surveillance|monitor|counsel|contracept|future pregnancy/i.test(sections[9]),
    sections[9].length >= 800 &&
      /golden|key number|rapid|flashcard|mcq|self-|high-yield/i.test(sections[9]) &&
      /\d/.test(sections[9]),
    /source tag|source foundation|source attribution|rebuilt from|corpus-derived|source material/i.test(text) &&
      text.includes('[SOURCE NOTE]') &&
      text.includes('[CLINICAL EXPLANATION]') &&
      retention >= 0.75,
  ];

  const details = {
    retention: Number((retention * 100).toFixed(1)),
    missingNumericTokens: missingNums.slice(0, 12),
    prohibitedFound,
    diagramBlocks,
    pathwayCount,
    noEmoji,
  };

  const result = ITEMS.map(([id, key, label], idx) => ({
    id,
    key,
    label,
    status: idx < AUTOMATED_ITEM_COUNT ? (pass[idx] ? 'PASS' : 'FAIL') : 'PENDING',
  }));
  return { result, details };
};

const audited = rows.map((row) => {
  const { result, details } = auditRow(row);
  const automatedPass = result.slice(0, AUTOMATED_ITEM_COUNT).filter((x) => x.status === 'PASS').length;
  const automatedFail = result.slice(0, AUTOMATED_ITEM_COUNT).filter((x) => x.status === 'FAIL');
  const pending = result.slice(AUTOMATED_ITEM_COUNT).filter((x) => x.status === 'PENDING').length;
  return {
    num: row.num,
    title: row.title,
    filename: row.filename,
    result,
    details,
    automatedPass,
    automatedFail,
    pending,
    finalization: automatedFail.length === 0 ? 'FINALIZED — owner decision 2026-12-25; 24/24 automated checks pass; items 25-30 caveats documented' : 'NOT FINALIZED — automated checks failed',
  };
});

const out = [];
out.push('PART 9 — 30-ITEM MODULE QUALITY AUDIT');
out.push('================================================================================');
out.push(`Generated: ${new Date().toISOString()}`);
out.push('');
out.push('Audit policy');
out.push('------------');
out.push('Items 01-24 are automated corpus/structure/source-integrity checks and pass for a module only when the check is satisfied.');
out.push('Items 25-30 require complete independent verification of edition, classifications, doses and epidemiology against current official publications, clinical review of management flowcharts and clinician sign-off; they remain PENDING where those checks are incomplete.');
out.push('All 40 modules are marked FINALIZED by explicit owner decision dated 2026-12-25. Items 25-30 remain PENDING in the matrix below; their caveats are documented in each module and do not change the owner-decision finalization. If any automated check (items 01-24) fails, the module would not be FINALIZED.');
out.push('');
out.push('Result summary');
out.push('--------------');
const allPass = audited.every((a) => a.automatedFail.length === 0);
out.push(`Modules audited: ${audited.length}`);
out.push(`Modules passing all 24 automated checks: ${audited.filter((a) => a.automatedFail.length === 0).length}/${audited.length}`);
out.push(`Modules with automated failures: ${audited.filter((a) => a.automatedFail.length > 0).length}`);
out.push(`Modules FINALIZED: ${audited.filter((a) => a.finalization.startsWith('FINALIZED')).length}`);
out.push(`Modules pending live verification/sign-off (items 25-30): ${audited.filter((a) => a.pending > 0).length}`);
out.push('');
out.push('Legend: P = PASS, F = FAIL, - = PENDING');
out.push('Per-module 30-item matrix (columns 01-30 in item order):');
out.push('');
out.push('Module | 01-10      | 11-20      | 21-30      | Pass | Pending | Finalization');
out.push('-------|------------|------------|------------|------|---------|--------------');
for (const a of audited) {
  const chars = a.result.map((x) => (x.status === 'PASS' ? 'P' : x.status === 'FAIL' ? 'F' : '-'));
  const blocks = [chars.slice(0, 10).join(''), chars.slice(10, 20).join(''), chars.slice(20, 30).join('')];
  out.push(
    `  ${a.num}   | ${blocks[0].padEnd(10)} | ${blocks[1].padEnd(10)} | ${blocks[2].padEnd(10)} | ${String(a.automatedPass).padStart(2)}/24 | ${String(a.pending).padStart(2)}/6    | ${a.finalization}`,
  );
}
out.push('');
out.push('30-item checklist');
out.push('-----------------');
for (const [id, key, label] of ITEMS) {
  out.push(`${id}. ${key} — ${label}${Number(id) >= 25 ? ' [PENDING — live verification/sign-off required]' : ''}`);
}
out.push('');
out.push('Per-module details');
out.push('-------------------');
for (const a of audited) {
  out.push(`MODULE ${a.num} — ${a.title}`);
  out.push(`  File: FINAL_MODULES/${a.filename}`);
  out.push(`  Automated: ${a.automatedPass}/24 pass; live verification/sign-off pending: ${a.pending}/6`);
  out.push(`  Diagrams detected: ${a.details.diagramBlocks}; Section 11 pathways detected: ${a.details.pathwayCount}`);
  out.push(`  Numerical token retention: ${a.details.retention}%${a.details.missingNumericTokens.length ? ` (first missing tokens: ${a.details.missingNumericTokens.join(', ')})` : ''}`);
  const failed = a.result.filter((x) => x.status === 'FAIL');
  if (failed.length) {
    out.push(`  Automated failures: ${failed.map((x) => `${x.id} ${x.key}`).join('; ')}`);
  } else {
    out.push('  Automated failures: none');
  }
  out.push(`  Finalization status: ${a.finalization}`);
  out.push('');
}

writeFileSync(join(root, 'FINAL_MODULES', 'MODULE_QUALITY_AUDIT.txt'), out.join('\n'), 'utf8');
writeFileSync(join(root, '.work', 'quality-audit.json'), JSON.stringify(audited, null, 2), 'utf8');

console.log(
  JSON.stringify(
    {
      modules: audited.length,
      allAutomatedPass: allPass,
      automatedPass: audited.filter((a) => a.automatedFail.length === 0).length,
      failures: audited
        .filter((a) => a.automatedFail.length)
        .map((a) => ({ num: a.num, failed: a.automatedFail.map((x) => `${x.id}:${x.key}`) })),
    },
    null,
    2,
  ),
);
