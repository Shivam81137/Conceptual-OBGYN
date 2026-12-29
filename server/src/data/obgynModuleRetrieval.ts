import {
  OBGYN_MODULE_CORPUS,
  type ObgynCorpusBlock,
  type ObgynCorpusModule,
  type ObgynCorpusSection,
} from './obgynModuleCorpus.js';
import type { ObgynTrack } from './obgynAiKnowledge.js';

/**
 * Deterministic retrieval + synthesis over the 40 finalized OBGYN modules.
 * ---------------------------------------------------------------------------
 * The keyless studio (and the live-model evidence pack) must be able to ground
 * answers in the same course text students read. This module indexes every
 * module by title + curated alias phrases, ranks the right module for a
 * question, and extracts the relevant definition / diagnosis / management /
 * exam-trap blocks without inventing any clinical facts.
 *
 * Retrieval is intentionally conservative: a single incidental mention inside
 * a module body is never enough to claim coverage. A question must match a
 * module title or one of its clinical aliases, otherwise the caller receives
 * `null` and can respond honestly that the topic is not covered.
 */

interface ModuleAliases {
  aliases: readonly string[];
}

const MODULE_ALIASES: Record<string, ModuleAliases> = {
  '01': {
    aliases: [
      'torch',
      'torch infections',
      'torch complex',
      'toxoplasmosis',
      'congenital toxoplasmosis',
      'rubella',
      'congenital rubella',
      'cytomegalovirus',
      'cmv',
      'congenital cmv',
      'herpes simplex in pregnancy',
      'genital herpes in pregnancy',
      'parvovirus',
      'parvovirus b19',
      'congenital syphilis',
      'syphilis in pregnancy',
      'varicella in pregnancy',
      'chickenpox in pregnancy',
      'congenital infections',
    ],
  },
  '02': {
    aliases: [
      'fetal growth restriction',
      'foetal growth restriction',
      'fgr',
      'iugr',
      'intrauterine growth restriction',
      'growth restriction',
      'small for gestational age',
      'sogc 442',
      'sogc guideline 442',
      'gordijn',
    ],
  },
  '03': {
    aliases: [
      'placenta praevia',
      'placenta previa',
      'previa',
      'low lying placenta',
      'placenta accreta',
      'placenta accreta spectrum',
      'pas',
      'morbidly adherent placenta',
      'rcog gtg 27a',
      'gtg 27a',
      'rcog 27a',
    ],
  },
  '04': {
    aliases: [
      'endometrial cancer',
      'endometrial carcinoma',
      'uterine cancer',
      'cancer of the corpus uteri',
      'corpus uteri cancer',
      'endometrial cancer staging',
      'esgo endometrial',
      'endometrial cancer adjuvant',
    ],
  },
  '05': {
    aliases: [
      'molecular endometrial cancer',
      'endometrial cancer adjuvant therapy',
      'endometrial hyperplasia',
      'polemut',
      'pole mutant',
      'mmrd',
      'p53abn',
      'nsmp',
      'molecular classification endometrial',
      'endometrial cancer molecular',
    ],
  },
  '06': {
    aliases: [
      'cervical precancer',
      'cin',
      'cervical intraepithelial neoplasia',
      'cervical dysplasia',
      'hpv associated lesions',
      'cin epigenetics',
      'cervical precancer epigenetics',
    ],
  },
  '07': {
    aliases: [
      'transformation zone',
      'tzone',
      'colposcopy',
      'diagnostic colposcopy',
      'squamocolumnar junction',
      'colposcopic',
      'colposcopy findings',
    ],
  },
  '08': {
    aliases: [
      'hpv virology',
      'hpv vaccination',
      'hpv vaccine',
      'prophylactic vaccination',
      'e6 e7',
      'e6/e7',
      'gardasil',
      'cervarix',
      'hpv oncoprotein',
    ],
  },
  '09': {
    aliases: [
      'primary hpv screening',
      'hpv screening',
      'lsil',
      'hsil',
      'glandular ais',
      'ais',
      'adenocarcinoma in situ',
      'hpv genotyping',
      'who 2021 screening',
      'primary hpv test',
    ],
  },
  '10': {
    aliases: [
      'cin treatment',
      'cin 2',
      'cin 3',
      'cin treatment modalities',
      'leep',
      'lltetz',
      'conization',
      'conisation',
      'cold knife conization',
      'ablation cin',
      'cervical ablation',
    ],
  },
  '11': {
    aliases: [
      'cancer pain',
      'cancer pain ladder',
      'pain ladder',
      'who analgesic ladder',
      'palliative care',
      'symptom relief',
      'palliative',
    ],
  },
  '12': {
    aliases: [
      'esgo follow-up',
      'picu',
      'pifu',
      'patient initiated follow up',
      'sentinel lymph node',
      'sentinel lymph node endometrial',
      'endometrial cancer follow up',
      'follow up endometrial cancer',
      'sln',
      'sentinel node biopsy',
      'oncological imaging',
      'hpv mirna',
      'mirna',
    ],
  },
  '13': {
    aliases: [
      'postmenopausal ovarian cyst',
      'postmenopausal ovarian cysts',
      'ovarian cyst postmenopausal',
      'ovarian cysts in postmenopausal women',
      'rcog gtg 34',
      'gtg 34',
      'rcog 34',
    ],
  },
  '14': {
    aliases: [
      'ohss',
      'ovarian hyperstimulation',
      'ovarian hyperstimulation syndrome',
      'hyperstimulation',
      'rcog gtg 5',
      'gtg 5',
      'green-top 5',
      'green top 5',
      'rcog 5',
    ],
  },
  '15': {
    aliases: [
      'umbilical cord prolapse',
      'cord prolapse',
      'ucp',
      'cord presentation',
      'prolapsed cord',
      'rcog gtg 50',
      'gtg 50',
      'green-top 50',
      'rcog 50',
    ],
  },
  '16': {
    aliases: [
      'antenatal corticosteroids',
      'antenatal corticosteroid',
      'acs',
      'betamethasone',
      'dexamethasone',
      'fetal lung maturity',
      'steroids for fetal lung maturity',
      'rcog gtg 74',
      'gtg 74',
      'rcog 74',
    ],
  },
  '17': {
    aliases: [
      'gbs',
      'group b streptococcus',
      'group b strep',
      'neonatal gbs',
      'early onset neonatal gbs',
      'early-onset neonatal gbs',
      'gbstrep',
      'rcog gtg 36',
      'gtg 36',
      'rcog 36',
    ],
  },
  '18': {
    aliases: [
      'assisted vaginal birth',
      'assisted vaginal delivery',
      'operative vaginal birth',
      'operative vaginal delivery',
      'forceps',
      'ventouse',
      'vacuum extraction',
      'vacuum delivery',
      'oasis',
      'obstetric anal sphincter injury',
      'perineal tear',
      'perineal tears',
      'rcog gtg 26',
      'gtg 26',
      'rcog gtg 29',
      'gtg 29',
    ],
  },
  '19': {
    aliases: [
      'hiv',
      'hiv in pregnancy',
      'hiv pregnancy',
      'bhiva',
      'bhiva 2025',
      'vertical transmission hiv',
      'mother to child transmission hiv',
    ],
  },
  '20': {
    aliases: [
      'hepatitis b',
      'hepatitis b in pregnancy',
      'hbv',
      'hbv pregnancy',
      'hbsag',
      'hbsag positive pregnancy',
    ],
  },
  '21': {
    aliases: [
      'uterine sarcoma',
      'uterine sarcomas',
      'leiomyosarcoma',
      'endometrial stromal sarcoma',
      'mesenchymal sarcoma',
      'uterine mesenchymal',
      'uterine pathology sarcomas',
    ],
  },
  '22': {
    aliases: [
      'gynae oncology complications',
      'gynae-oncology complications',
      'gynaecological oncology complications',
      'gynae oncology radiotherapy',
      'gynae oncology',
      'gynae-oncology',
      'gynaecological oncology',
      'chemotherapy in gynae oncology',
      'radiotherapy gynae',
      'radiotherapy in gynaecological oncology',
      'modern radiotherapy',
      'calvert',
      'calvert dosing',
      'eras gynae',
      'pk pd gynae',
    ],
  },
  '23': {
    aliases: ['chronic pelvic pain', 'pelvic pain', 'cpp', 'rcog gtg 41', 'gtg 41', 'rcog 41'],
  },
  '24': {
    aliases: [
      'premenstrual syndrome',
      'premenstrual',
      'pms',
      'pmdd',
      'premenstrual dysphoric disorder',
      'ispmd',
      'naps',
    ],
  },
  '25': {
    aliases: ['shoulder dystocia', 'rcog gtg 42', 'gtg 42', 'helpperr', 'mcroberts'],
  },
  '26': {
    aliases: [
      'ecv',
      'breech',
      'breech presentation',
      'breech delivery',
      'breech birth',
      'external cephalic version',
      'rcog gtg 20a',
      'gtg 20a',
      'rcog gtg 20b',
      'gtg 20b',
    ],
  },
  '27': {
    aliases: [
      'obesity in pregnancy',
      'maternal obesity',
      'obese pregnancy',
      'pregnancy obesity',
      'rcog gtg 72',
      'gtg 72',
      'rcog 72',
    ],
  },
  '28': {
    aliases: [
      'breast cancer in pregnancy',
      'pregnancy and breast cancer',
      'pregnancy breast cancer',
      'gestational breast cancer',
      'rcog gtg 12',
      'gtg 12',
      'rcog 12',
    ],
  },
  '29': {
    aliases: [
      'bladder pain syndrome',
      'painful bladder syndrome',
      'interstitial cystitis',
      'bps',
      'rcog gtg 70',
      'gtg 70',
      'rcog 70',
    ],
  },
  '30': {
    aliases: [
      'cardiovascular disease and pregnancy',
      'cardiovascular disease in pregnancy',
      'cardiovascular pregnancy',
      'cvd pregnancy',
      'esc 2025',
      '2025 esc',
      'esc guidelines pregnancy',
      'esc guideline pregnancy',
    ],
  },
  '31': {
    aliases: [
      'heart failure in pregnancy',
      'heart failure pregnancy',
      'heart failure during pregnancy',
      'smfm',
      'smfm consult 73',
      'peripartum cardiomyopathy',
    ],
  },
  '32': {
    aliases: [
      'pregnancy and heart disease',
      'pregnancy heart disease',
      'heart disease in pregnancy',
      'acog pb 212',
      'acog 212',
      'pqcnc',
      'cardiac disease in pregnancy',
    ],
  },
  '33': {
    aliases: [
      'anemia in pregnancy',
      'anaemia in pregnancy',
      'iron deficiency anaemia pregnancy',
      'iron deficiency anemia pregnancy',
      'prevention of pph',
      'figo 2025 anemia',
      'figo anemia',
      'figo anaemia',
    ],
  },
  '34': {
    aliases: [
      'preconception care figo',
      'preconception care preterm birth',
      'preconception care to prevent preterm birth',
      'preconception care and preterm birth',
      'preconception care to prevent',
      'figo 2025 preconception',
      'figo preconception',
      'preterm birth prevention',
      'preconception care strategy',
    ],
  },
  '35': {
    aliases: [
      'preconception care',
      'preconception care guideline',
      'preconception care arch',
      'preconception care 2026',
      'arch gynecol obstet',
    ],
  },
  '36': {
    aliases: [
      'normal labor',
      'normal labour',
      'normal labor physiology',
      'stages of labor',
      'stages of labour',
      'labor stages',
      'labour stages',
      'labor management',
      'labour management',
      'cardinal movements labor',
      'cardinal movements of labor',
      'first stage labor',
      'second stage labor',
      'third stage labor',
      'physiology of labor',
      'physiology of labour',
    ],
  },
  '37': {
    aliases: [
      'antenatal fetal surveillance',
      'antenatal fetal health surveillance',
      'sogc 441',
      'sogc guideline 441',
      'fetal surveillance sogc',
      'antenatal surveillance sogc',
    ],
  },
  '38': {
    aliases: [
      'antenatal fetal surveillance statpearls',
      'fetal surveillance statpearls',
      'statpearls fetal surveillance',
      'antenatal surveillance',
    ],
  },
  '39': {
    aliases: [
      'puberty endotext',
      'normal and abnormal puberty',
      'abnormal puberty',
      'precocious puberty',
      'delayed puberty',
      'puberty disorders',
    ],
  },
  '40': {
    aliases: [
      'physiology of puberty',
      'puberty physiology',
      'puberty statpearls',
      'pubertal physiology',
    ],
  },
};

const STOPWORDS = new Set([
  'what', 'which', 'how', 'when', 'where', 'why', 'who', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'the', 'a', 'an', 'of', 'in', 'on', 'for', 'to', 'and', 'or', 'with', 'by', 'from', 'about', 'into', 'at',
  'do', 'does', 'did', 'can', 'could', 'should', 'would', 'please', 'tell', 'me', 'explain', 'describe',
  'define', 'discuss', 'give', 'write', 'short', 'brief', 'note', 'notes', 'management', 'managed', 'manage',
  'treatment', 'treat', 'treated', 'therapy', 'protocol', 'regimen', 'dose', 'dosage', 'doses', 'summary',
  'summarise', 'summarize', 'overview', 'review', 'causes', 'cause', 'features', 'clinical', 'stages', 'stage',
  'pregnancy', 'pregnant', 'obstetric', 'obstetrics', 'gynae', 'gynaecology', 'gynecology', 'patient',
  'patients', 'use', 'used', 'using', 'first', 'line', 'drug', 'drugs', 'steps', 'step', 'important',
]);

const CONTENT_STOPWORDS = new Set([
  'what', 'which', 'how', 'when', 'where', 'why', 'who', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'the', 'a', 'an', 'of', 'in', 'on', 'for', 'to', 'and', 'or', 'with', 'by', 'from', 'about', 'into', 'at',
  'do', 'does', 'did', 'can', 'could', 'should', 'would', 'please', 'tell', 'me', 'explain', 'describe',
  'define', 'discuss', 'give', 'write', 'patient', 'patients', 'use', 'used', 'using', 'summary',
]);

const normalise = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const phraseMatches = (normalisedHaystack: string, normalisedPhrase: string): boolean => {
  if (!normalisedPhrase) return false;
  const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(normalisedPhrase)}(?:s|es)?([^a-z0-9]|$)`);
  return pattern.test(normalisedHaystack);
};

const tokenise = (value: string, stopwords: ReadonlySet<string>): string[] =>
  normalise(value)
    .split(' ')
    .filter((token) => token.length >= 2 && !stopwords.has(token));

interface IndexedModule {
  module: ObgynCorpusModule;
  aliases: readonly string[];
  titleTokens: ReadonlySet<string>;
}

interface IndexedModuleEntry {
  indexed: IndexedModule;
}

const INDEX: readonly IndexedModuleEntry[] = OBGYN_MODULE_CORPUS.map((module) => ({
  indexed: {
    module,
    aliases: (MODULE_ALIASES[module.num]?.aliases ?? []).map(normalise),
    titleTokens: new Set(tokenise(module.title, STOPWORDS)),
  },
}));

export interface ObgynModuleMatch {
  module: ObgynCorpusModule;
  score: number;
  matchedAliases: string[];
}

/**
 * Finds the module that genuinely covers a question. Returns `null` when no
 * title/alias matches strongly enough, so unsupported topics can be flagged
 * rather than answered with an unrelated module.
 */
/**
 * Negative-context guards: aliases that are shared vocabulary with other
 * subjects only count when the question carries the module's own context.
 * Without these, "dexamethasone dose in COVID" retrieves the antenatal
 * corticosteroid module, "ACS management" (acute coronary syndrome) does
 * the same, and "sentinel lymph node biopsy in breast cancer" retrieves the
 * gynae-oncology follow-up module.
 */
const CONTEXTUAL_ALIASES: Record<string, { aliases: ReadonlySet<string>; context: RegExp }> = {
  '16': {
    aliases: new Set(['acs', 'dexamethasone', 'betamethasone']),
    context: /antenatal|pregnan|fetal|foetal|preterm|labou?r|gestation|lung maturity|rcog|gtg/,
  },
  '12': {
    aliases: new Set(['sentinel lymph node', 'sentinel node biopsy', 'sln']),
    context: /endometri|gynae|gyne|uterine|uterus|cervical|ovarian|vulvar|esgo|follow up/,
  },
  '19': {
    aliases: new Set(['hiv']),
    context: /pregnan|perinatal|postpartum|bhiva|vertical|mother to child|breastfeed/,
  },
  '20': {
    aliases: new Set(['hepatitis b', 'hbv']),
    context: /pregnan|perinatal|postpartum|hbsag|vertical|mother to child|newborn|neonatal/,
  },
};

const aliasCountsInContext = (moduleNum: string, alias: string, normalisedQuery: string): boolean => {
  const guard = CONTEXTUAL_ALIASES[moduleNum];
  if (!guard || !guard.aliases.has(alias)) return true;
  return guard.context.test(normalisedQuery);
};

export const retrieveObgynModule = (query: string): ObgynModuleMatch | null => {
  const normalisedQuery = normalise(query);
  if (!normalisedQuery) return null;

  /* Dedupe query tokens so a repeated word cannot inflate the title score. */
  const queryTokens = [...new Set(tokenise(query, STOPWORDS))];
  let best: ObgynModuleMatch | null = null;

  for (const { indexed } of INDEX) {
    let score = 0;
    const matchedAliases: string[] = [];

    for (const alias of indexed.aliases) {
      if (!phraseMatches(normalisedQuery, alias)) continue;
      if (!aliasCountsInContext(indexed.module.num, alias, normalisedQuery)) continue;
      score += alias.includes(' ') ? 12 : 8;
      matchedAliases.push(alias);
    }

    if (queryTokens.length > 0) {
      for (const token of queryTokens) {
        if (indexed.titleTokens.has(token)) score += 2;
      }
    }

    if (score < 8) continue;
    if (!best || score > best.score) {
      best = { module: indexed.module, score, matchedAliases };
    }
  }

  return best;
};

/* ============================================================================
   Block helpers
   ========================================================================== */

const cleanHeading = (text: string): string =>
  text
    .replace(/^#+\s*/, '')
    .replace(/^\d+(?:\.\d+)*\.?\s*/, '')
    .replace(/^[A-Z]\.\s+/, '')
    .trim();

interface BlockGroup {
  heading: string | null;
  blocks: ObgynCorpusBlock[];
  order: number;
}

const groupSection = (section: ObgynCorpusSection | undefined): BlockGroup[] => {
  if (!section) return [];
  const groups: BlockGroup[] = [];
  let current: BlockGroup = { heading: null, blocks: [], order: 0 };
  const pushCurrent = (): void => {
    if (current.heading !== null || current.blocks.length > 0) groups.push(current);
  };

  for (const block of section.blocks) {
    if (block.type === 'heading') {
      pushCurrent();
      current = { heading: block.text, blocks: [], order: groups.length };
    } else {
      current.blocks.push(block);
    }
  }
  pushCurrent();
  return groups;
};

const stripMarkdownNoise = (text: string): string =>
  text
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const truncate = (text: string, max: number): string => {
  const clean = stripMarkdownNoise(text);
  if (clean.length <= max) return clean;
  const slice = clean.slice(0, max - 1);
  const boundary = slice.lastIndexOf(' ');
  const cut = boundary > max * 0.6 ? slice.slice(0, boundary) : slice;
  return `${cut.trimEnd().replace(/[,;:.\-–—(]$/, '')}…`;
};

interface RenderLimits {
  maxItems: number;
  maxItemChars: number;
  maxTextChars: number;
  maxTableRows: number;
  maxCellChars: number;
}

const DEFAULT_LIMITS: RenderLimits = {
  maxItems: 3,
  maxItemChars: 240,
  maxTextChars: 360,
  maxTableRows: 5,
  maxCellChars: 120,
};

const renderTable = (rows: readonly string[][], limits: RenderLimits): string => {
  if (rows.length === 0) return '';
  const usable = rows.slice(0, limits.maxTableRows).filter((row) => row.length > 0);
  if (usable.length === 0) return '';
  const columns = Math.max(...usable.map((row) => row.length));
  const cells = usable.map((row) =>
    Array.from({ length: columns }, (_, index) =>
      truncate(row[index] ?? '', limits.maxCellChars).replace(/\|/g, '\\|'),
    ),
  );
  const header = cells[0];
  const separator = header.map(() => '---');
  const body = cells.slice(1);
  return [header, separator, ...body].map((row) => `| ${row.join(' | ')} |`).join('\n');
};

const renderBlock = (block: ObgynCorpusBlock, limits: RenderLimits): string => {
  switch (block.type) {
    case 'heading':
      return `**${cleanHeading(block.text)}**`;
    case 'paragraph':
    case 'subheading':
    case 'pre': {
      const trap = block.text.match(/^TRAP:\s*(?:examiner trap\s*[-–—:]\s*)?([\s\S]+)$/i);
      if (trap) return `> **Examiner trap:** ${truncate(trap[1], limits.maxTextChars)}`;
      return truncate(block.text, limits.maxTextChars);
    }
    case 'bullets':
      return block.items
        .slice(0, limits.maxItems)
        .map((item) => `- ${truncate(item, limits.maxItemChars)}`)
        .join('\n');
    case 'numbered':
      return block.items
        .slice(0, limits.maxItems)
        .map((item, index) => `${index + 1}. ${truncate(item, limits.maxItemChars)}`)
        .join('\n');
    case 'table':
      return renderTable(block.rows, limits);
    case 'alert':
      return `> **${block.title ? `${stripMarkdownNoise(block.title)}: ` : ''}${truncate(block.text, limits.maxTextChars)}**`;
    default:
      return '';
  }
};

const renderGroup = (group: BlockGroup, limits: RenderLimits): string => {
  const body = group.blocks
    .map((block) => renderBlock(block, limits))
    .filter((chunk) => chunk.length > 0)
    .join('\n\n');
  if (group.heading === null) return body;
  return body ? `**${cleanHeading(group.heading)}**\n${body}` : `**${cleanHeading(group.heading)}**`;
};

const sectionByNum = (module: ObgynCorpusModule, num: string): ObgynCorpusSection | undefined =>
  module.sections.find((section) => section.num === num);

const META_HEADING_RE = /high-yield|golden rules|examiner trap|rapid recall|rapid-fire|master numbers|comparison table|key differences|frequently confused|mcqs/i;

interface ScoredGroup {
  group: BlockGroup;
  score: number;
  index: number;
}

/**
 * Renders the highest-scoring groups first so the clinical priorities of the
 * question are always covered (for example delivery timing in FGR, intrapartum
 * and neonatal prophylaxis in HIV), then presents them in source order.
 */
const pickGroupsByBudget = (
  scored: readonly ScoredGroup[],
  budget: number,
  limits: RenderLimits,
  maxGroups = 8,
): string => {
  const ranked = [...scored]
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, maxGroups);

  const selected: Array<{ index: number; rendered: string }> = [];
  let used = 0;
  for (const entry of ranked) {
    const rendered = renderGroup(entry.group, limits);
    if (!rendered) continue;
    if (selected.length > 0 && used + rendered.length > budget) continue;
    selected.push({ index: entry.index, rendered });
    used += rendered.length;
  }

  return selected
    .sort((a, b) => a.index - b.index)
    .map((entry) => entry.rendered)
    .join('\n\n');
};

const extractDefinition = (module: ObgynCorpusModule, budget = 750): string => {
  const section = sectionByNum(module, '02');
  if (!section) return '';
  const blocks = section.blocks.filter((block) => block.type !== 'heading').slice(0, 4);
  const limits: RenderLimits = { ...DEFAULT_LIMITS, maxTextChars: 420, maxItems: 3, maxItemChars: 240, maxTableRows: 4 };
  const chunks: string[] = [];
  let used = 0;
  for (const block of blocks) {
    const rendered = renderBlock(block, limits);
    if (!rendered) continue;
    if (chunks.length > 0 && used + rendered.length > budget) break;
    chunks.push(rendered);
    used += rendered.length;
  }
  return chunks.join('\n\n');
};

interface TrapItem {
  text: string;
  source: string;
  /** True when the module lists it as a classic mistake / examiner trap. */
  trap: boolean;
}

const extractTrapItems = (module: ObgynCorpusModule): TrapItem[] => {
  const items: TrapItem[] = [];
  const seen = new Set<string>();
  const add = (text: string, source: string, trap: boolean): void => {
    const clean = stripMarkdownNoise(text).replace(/^TRAP:\s*examiner trap\s*[-–—:]\s*/i, '').trim();
    if (clean.length < 24) return;
    const key = clean.slice(0, 80).toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ text: clean, source, trap });
  };

  for (const section of module.sections) {
    let metaMode = false;
    let subMode: 'positive' | 'trap' | 'other' = 'other';
    for (const block of section.blocks) {
      if (block.type === 'heading') {
        const heading = block.text;
        const topLevel = /^\d+\.\d+/.test(cleanHeading(heading)) || /^10\.\d+/.test(heading);
        if (topLevel) {
          metaMode = section.num === '10' && META_HEADING_RE.test(heading);
          if (/examiner trap|frequently confused/i.test(heading)) subMode = 'trap';
          else if (/golden|pearl|rapid|last-minute|high-yield|rule/i.test(heading)) subMode = 'positive';
          else subMode = 'other';
        } else if (metaMode) {
          if (/examiner trap|frequently confused/i.test(heading)) subMode = 'trap';
          else if (/golden|pearl|rapid|last-minute|high-yield|key number|key numerical|master|rule/i.test(heading)) subMode = 'positive';
          else subMode = 'other';
        } else {
          subMode = 'other';
        }
        continue;
      }

      if (block.type === 'paragraph' && /^TRAP:/i.test(block.text)) {
        add(block.text, section.num, true);
        continue;
      }
      if (!metaMode) continue;
      if (block.type === 'bullets' || block.type === 'numbered') {
        for (const item of block.items) add(item, section.num, subMode === 'trap');
      } else if (block.type === 'paragraph' && subMode !== 'other' && block.text.length >= 24) {
        add(block.text, section.num, subMode === 'trap');
      }
    }
  }
  return items;
};

/* ============================================================================
   References derived from the module's own title / source tag
   ========================================================================== */

const splitTitle = (title: string): string => {
  const parts = title
    .split(/\s*[:—]\s*/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length > 1) {
    if (/^(clinical practice guideline|guideline|consensus|review|update)$/i.test(parts[0])) {
      return parts.slice(1).join(': ');
    }
    return parts[0];
  }
  return title;
};

const cleanReferenceTitle = (title: string): string =>
  title
    .replace(/\s*\((?:SOGC|RCOG|ACOG|FIGO|GTG|SMFM|ESC|BHIVA)[^)]*\)\s*$/i, '')
    .trim();

const deriveModuleReferences = (module: ObgynCorpusModule): string[] => {
  const refs: string[] = [];
  const add = (value: string | undefined, max = 160): void => {
    if (!value) return;
    const clean = value.replace(/\[SOURCE NOTE\]/gi, '').replace(/\s+/g, ' ').replace(/[.;,\s]+$/, '').trim();
    if (clean.length < 3) return;
    if (refs.some((existing) => existing.toLowerCase() === clean.toLowerCase())) return;
    refs.push(clean.slice(0, max));
  };

  const title = module.title;
  const baseTitle = cleanReferenceTitle(splitTitle(title));
  const sourceTag = module.sourceTag;

  const rcogMatch = title.match(/RCOG GTG\s+([0-9]+[a-z]?(?:\s*(?:&|\/)\s*[0-9]+[a-z]?)*)/i);
  if (rcogMatch) add(`RCOG Green-top Guideline No. ${rcogMatch[1].replace(/\s*\/\s*/g, ' and ').replace(/\s*&\s*/g, ' and ')}: ${baseTitle}`);

  const sogcInSource = sourceTag ? /SOGC\s+(?:Clinical Practice Guideline|Guideline)\s+No\.?\s*\d+/i.test(sourceTag) : false;
  const sogcMatch = !sogcInSource ? title.match(/SOGC Guideline No\.?\s*(\d+)/i) : null;
  if (sogcMatch) add(`SOGC Clinical Practice Guideline No. ${sogcMatch[1]}: ${baseTitle}`);

  const bhivaMatch = title.match(/BHIVA\s+(\d{4})/i);
  if (bhivaMatch) add(`BHIVA ${bhivaMatch[1]} guideline: HIV in Pregnancy and Postpartum`);

  const acogInSource = sourceTag ? /ACOG Practice Bulletin No\.?\s*\d+/i.test(sourceTag) : false;
  const acogMatch = !acogInSource ? title.match(/ACOG PB\s*(\d+)/i) : null;
  if (acogMatch) add(`ACOG Practice Bulletin No. ${acogMatch[1]}: ${baseTitle}`);

  const escInSource = sourceTag ? /ESC Guidelines/i.test(sourceTag) : false;
  if (!escInSource && /ESC Guidelines/i.test(title)) add('2025 ESC Guidelines for the management of cardiovascular disease and pregnancy');
  const smfmInSource = sourceTag ? /SMFM/i.test(sourceTag) : false;
  if (!smfmInSource && /SMFM/i.test(title)) add('SMFM Consult Series #73: Heart Failure in Pregnancy and Postpartum');

  add(sourceTag, 220);

  if (refs.length === 0) add(`Conceptual OBGYN Module ${module.num}: ${baseTitle}`);
  return refs.slice(0, 4);
};

export const getModuleReferences = (module: ObgynCorpusModule): string[] => deriveModuleReferences(module);

/* ============================================================================
   Answer synthesis
   ========================================================================== */

export interface ModuleAnswerOptions {
  mode: 'ask' | 'flashcards';
  track: ObgynTrack;
  /** Original student question — used to focus the extracted clinical content. */
  query?: string;
}

export interface ModuleAnswerDraft {
  answer: string;
  highYieldPearl: string;
  followUpQuestions: string[];
  sourceTag: string;
  references: string[];
}

const MANAGEMENT_INTENT_RE =
  /manag|treat|therap|protocol|regimen|dose|drug|prevent|prophylax|deliver|screening|care|initial|first.line|stepwise|resuscitat|induc|surveillance|monitor/i;
const DIAGNOSIS_INTENT_RE =
  /diagnos|investigat|criteria|classif|staging|grade|grading|feature|clinical presentation|sign|symptom|definition|pathophys|risk factor|aetiolog|etiology|complication|interpret|score/i;

const MANAGEMENT_PRIORITY_RE =
  /immediate|first action|outpatient|admission|antiretroviral|delivery planning|mode and urgency|manual elevation|stage-specific|management of the first|management of the second|management of the third|fluid|paracentesis|thromboprophylaxis|intrapartum|neonatal|prevention|general principles|diagnos|treatment|management|surveillance|mode of birth|mode of delivery/i;

const DIAGNOSIS_PRIORITY_RE =
  /definition|classification|grading|staging|diagnos|criteria|investigation|ultrasound|imaging|doppler|examination|clinical|screen|test|threshold/i;

const scoreGroups = (
  groups: readonly BlockGroup[],
  query: string,
  focus: 'management' | 'diagnosis' | 'general',
): ScoredGroup[] => {
  const queryTokens = tokenise(query, CONTENT_STOPWORDS).filter((token) => token.length >= 3);
  const priorityRe = focus === 'diagnosis' ? DIAGNOSIS_PRIORITY_RE : MANAGEMENT_PRIORITY_RE;

  const scored = groups.map((group, index) => {
    const heading = group.heading ? cleanHeading(group.heading) : '';
    const headingLower = heading.toLowerCase();
    if (group.heading === null) return { group, score: -1, index };
    if (META_HEADING_RE.test(heading)) return { group, score: -100, index };

    const textLower = group.blocks
      .map((block) => (block.type === 'paragraph' || block.type === 'heading' ? block.text : block.type === 'bullets' || block.type === 'numbered' ? block.items.join(' ') : block.type === 'table' ? block.rows.flat().join(' ') : block.type === 'alert' ? block.text : ''))
      .join(' ')
      .toLowerCase();

    let score = 0;
    for (const token of queryTokens) {
      if (headingLower.includes(token)) score += 3;
      else if (textLower.includes(token)) score += 0.5;
    }
    if (priorityRe.test(heading)) score += 4;
    score += Math.max(0, 6 - index * 0.75);
    return { group, score, index };
  });

  return scored.filter((entry) => entry.score > 0);
};

const buildCoreContent = (module: ObgynCorpusModule, query: string, track: ObgynTrack = 'PG'): string => {
  const wantsDiagnosis = DIAGNOSIS_INTENT_RE.test(query) && !MANAGEMENT_INTENT_RE.test(query);
  const focus: 'management' | 'diagnosis' | 'general' = wantsDiagnosis ? 'diagnosis' : MANAGEMENT_INTENT_RE.test(query) ? 'management' : 'general';
  const section = sectionByNum(module, focus === 'diagnosis' ? '08' : '10');
  if (!section) return '';

  const groups = groupSection(section);
  const intro = groups.find((group) => group.heading === null);
  const selected = scoreGroups(
    groups.filter((group) => group.heading !== null),
    query,
    focus,
  );

  /* Genuine UG/PG depth split: UG gets the definition + core steps in a
     tighter budget; PG gets the fuller management / criteria / traps. */
  const limits: RenderLimits =
    track === 'UG'
      ? { ...DEFAULT_LIMITS, maxItems: 2, maxItemChars: 200, maxTextChars: 280, maxTableRows: 4, maxCellChars: 110 }
      : { ...DEFAULT_LIMITS, maxItems: 3, maxItemChars: 240, maxTextChars: 340, maxTableRows: 5, maxCellChars: 130 };
  const introText = intro ? renderGroup(intro, limits) : '';
  const budget =
    track === 'UG'
      ? focus === 'diagnosis'
        ? 2200
        : focus === 'management'
          ? 3200
          : 2600
      : focus === 'diagnosis'
        ? 4000
        : focus === 'management'
          ? 6000
          : 4800;
  const parts = [introText, pickGroupsByBudget(selected, budget, limits)].filter((part) => part.length > 0);
  return parts.join('\n\n');
};

const pickPearl = (module: ObgynCorpusModule, trapItems: readonly TrapItem[]): string => {
  const positive = trapItems.find((item) => !item.trap && item.text.length >= 30);
  if (positive) return truncate(positive.text, 220);

  /* No positive rapid-recall list in this module: use the opening clinical
     principle from management (never an "examiner trap" sentence). */
  const section = sectionByNum(module, '10');
  for (const group of groupSection(section)) {
    if (group.heading !== null && META_HEADING_RE.test(group.heading)) continue;
    for (const block of group.blocks) {
      if (block.type === 'paragraph' && block.text.length >= 30 && !/^TRAP:/i.test(block.text)) {
        return truncate(block.text, 220);
      }
      if (block.type === 'bullets' || block.type === 'numbered') {
        const item = block.items.find((candidate) => candidate.length >= 30);
        if (item) return truncate(item, 220);
      }
    }
  }

  const definition = extractDefinition(module, 260);
  return truncate(definition || module.title, 220);
};

const shortTitle = (module: ObgynCorpusModule): string => splitTitle(module.title);

const buildFollowUps = (module: ObgynCorpusModule): string[] => {
  const subject = shortTitle(module);
  return [
    `What are the key diagnostic criteria for ${subject}?`,
    `Walk through the management of ${subject} step by step`,
    `Which examiner traps matter most in ${subject}?`,
  ];
};

const composeAskAnswer = (module: ObgynCorpusModule, track: ObgynTrack, query: string): ModuleAnswerDraft => {
  const definition = extractDefinition(module, track === 'UG' ? 450 : 750);
  const core = buildCoreContent(module, query, track);
  const trapItems = extractTrapItems(module);
  const pearl = pickPearl(module, trapItems);
  const trapText =
    trapItems.length > 0
      ? trapItems
          .slice(0, track === 'UG' ? 2 : 3)
          .map((item) => `- ${item.trap ? '**Trap to avoid:** ' : ''}${truncate(item.text, track === 'UG' ? 180 : 220)}`)
          .join('\n')
      : `- Focus on the exact thresholds and first-line steps above — they are the highest-yield facts in this module.`;

  const overviewParts = [definition].filter((part) => part.length > 0);
  const body = [
    '🧠 **Core Clinical Concept / Summary**',
    `**${shortTitle(module)} — grounded in Module ${module.num}**`,
    ...(overviewParts.length > 0 ? [`**Definition / overview**\n${overviewParts[0]}`] : []),
    core,
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');

  return {
    answer: `🎯 **High-Yield Exam Pearl:** ${pearl}\n\n${body}\n\n⚡ **Rapid Recall & Exam Trap**\n\n${trapText}`,
    highYieldPearl: pearl,
    followUpQuestions: buildFollowUps(module),
    sourceTag: `Grounded in Module ${module.num}: ${shortTitle(module)} • ${track} framing`,
    references: deriveModuleReferences(module),
  };
};

const buildModuleFlashcards = (module: ObgynCorpusModule, track: ObgynTrack): ModuleAnswerDraft => {
  const rows: Array<{ question: string; reveal: string }> = [];
  const definition = extractDefinition(module, 480);
  if (definition) {
    rows.push({ question: `Define ${shortTitle(module)}`, reveal: truncate(definition, 220) });
  }

  const section = sectionByNum(module, '10');
  const groups = groupSection(section).filter((group) => group.heading !== null && !META_HEADING_RE.test(group.heading));
  const maxCards = track === 'UG' ? 5 : 8;
  for (const group of groups) {
    if (rows.length >= maxCards) break;
    const heading = cleanHeading(group.heading ?? '');
    const firstBlock = group.blocks.find((block) => block.type !== 'heading');
    if (!firstBlock) continue;
    let reveal = '';
    if (firstBlock.type === 'paragraph' || firstBlock.type === 'alert') reveal = firstBlock.text;
    else if (firstBlock.type === 'bullets' || firstBlock.type === 'numbered') reveal = firstBlock.items.slice(0, 2).join('; ');
    else if (firstBlock.type === 'table') reveal = firstBlock.rows.slice(1, 2).map((row) => row.join(' — ')).join('; ');
    if (!reveal) continue;
    rows.push({ question: `${heading}: key points?`, reveal: truncate(reveal, 190) });
  }

  if (rows.length < 5) {
    for (const item of extractTrapItems(module)) {
      if (rows.length >= maxCards) break;
      rows.push({ question: 'True or false / exam trap', reveal: truncate(item.text, 190) });
    }
  }

  const table = rows
    .slice(0, maxCards)
    .map((row, index) => `| ${index + 1} | ${row.question.replace(/\|/g, '\\|')} | ${row.reveal.replace(/\|/g, '\\|')} |`)
    .join('\n');

  const traps = extractTrapItems(module).slice(0, 2);

  return {
    answer: `🧠 **Core Clinical Concept / Summary**

**Rapid Deck · ${shortTitle(module)} (${track})** — cover the reveal column, answer aloud, then check.

| # | Rapid-fire question | Reveal |
| --- | --- | --- |
${table}

⚡ **Rapid Recall & Exam Trap**

${traps.length > 0 ? traps.map((item) => `- ${item.trap ? '**Trap to avoid:** ' : ''}${truncate(item.text, 220)}`).join('\n') : '- Recall the key numbers and first-line steps before re-reading the module.'}`,
    highYieldPearl: pickPearl(module, traps),
    followUpQuestions: buildFollowUps(module),
    sourceTag: `Grounded in Module ${module.num}: ${shortTitle(module)} • ${track} framing`,
    references: deriveModuleReferences(module),
  };
};

/** Synthesises a concise, fully-grounded studio answer from a matched module. */
export const composeModuleAnswer = (
  match: ObgynModuleMatch,
  options: ModuleAnswerOptions,
): ModuleAnswerDraft =>
  options.mode === 'flashcards'
    ? buildModuleFlashcards(match.module, options.track)
    : composeAskAnswer(match.module, options.track, options.query ?? '');

/** Compact evidence block handed to live models (and useful for audit/tests). */
export const buildModuleEvidenceMarkdown = (
  match: ObgynModuleMatch,
  track: ObgynTrack,
  query = '',
): string => {
  const { module } = match;
  const definition = extractDefinition(module, track === 'UG' ? 600 : 900);
  const core = buildCoreContent(module, query, track);
  const traps = extractTrapItems(module)
    .slice(0, 4)
    .map((item) => `- ${item.trap ? 'Trap to avoid: ' : ''}${truncate(item.text, 260)}`)
    .join('\n');
  const refs = deriveModuleReferences(module);

  return [
    `MODULE SOURCE (highest authority): Conceptual OBGYN Module ${module.num} — ${module.title}`,
    module.sourceTag ? `ORIGINAL SOURCE TAG: ${module.sourceTag}` : 'ORIGINAL SOURCE TAG: finalized course module',
    `DEFINITION / OVERVIEW:\n${definition}`,
    `CLINICAL CONTENT (reuse these exact facts, doses, thresholds and steps):\n${core}`,
    traps ? `EXAM TRAPS:\n${traps}` : '',
    `ADMISSIBLE REFERENCES FOR THIS MODULE:\n${refs.map((ref) => `- ${ref}`).join('\n')}`,
    `Track: ${track}. Do not add facts that are absent from this evidence block unless they come from an approved named source.`,
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');
};
