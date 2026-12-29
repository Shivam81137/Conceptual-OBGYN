import type { FinalBlock, FinalModule, FinalSection } from '@/lib/finalModule';
import type { ModuleFlowchart } from '@/data/studio/moduleFlowcharts';
import type { ModuleOverview } from '@/data/studio/moduleOverviews';
import type { StudioModule } from '@/data/studio/types';
import type { TrackId } from '@/types/tracks';

/**
 * Full-text search over every Revision Studio module.
 * ---------------------------------------------------------------------------
 * The index covers module titles/overviews/tags, all 11 finalized note sections
 * (including tables, alerts and the curated Section 11 flowcharts), golden
 * rules/examiner traps, flashcards and MCQs. Entries keep both the display text
 * and a normalised copy so searching is case-, punctuation- and hyphen-tolerant
 * while snippets still show the original clinical wording.
 */

export type SearchEntryKind = 'module' | 'section' | 'pearls' | 'flashcard' | 'mcq';

export interface SearchEntry {
  id: string;
  kind: SearchEntryKind;
  track: TrackId;
  moduleId: string;
  moduleNumber: string;
  moduleTitle: string;
  title: string;
  context: string;
  body: string;
  sectionNum?: string;
  tab: 'notes' | 'simulator' | 'flashcards';
  titleNorm: string;
  bodyNorm: string;
}

export interface RankedSearchEntry {
  entry: SearchEntry;
  score: number;
}

export interface SearchResult {
  entry: SearchEntry;
  score: number;
  snippet: string;
}

const KIND_WEIGHT: Record<SearchEntryKind, number> = {
  module: 12,
  section: 8,
  pearls: 5,
  flashcard: 2,
  mcq: 1,
};

const KIND_TIE_BREAK: Record<SearchEntryKind, number> = {
  module: 0,
  section: 1,
  pearls: 2,
  flashcard: 3,
  mcq: 4,
};

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function queryTokenList(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return normalized.split(' ').filter(Boolean);
}

export function formatModuleNumber(number: number): string {
  return String(number).padStart(2, '0');
}

function createEntry(input: Omit<SearchEntry, 'titleNorm' | 'bodyNorm'>): SearchEntry {
  return {
    ...input,
    titleNorm: normalizeSearchText(input.title),
    bodyNorm: normalizeSearchText(input.body),
  };
}

function blockText(block: FinalBlock): string[] {
  switch (block.type) {
    case 'heading':
    case 'subheading':
    case 'paragraph':
    case 'pre':
      return [block.text];
    case 'bullets':
    case 'numbered':
      return [...block.items];
    case 'table':
      return [block.title ?? '', ...block.rows.flat()].filter(Boolean);
    case 'alert':
      return [block.title ?? '', block.text].filter(Boolean);
    default:
      return [];
  }
}

function sectionPlainText(section: FinalSection, flowcharts: readonly ModuleFlowchart[] = []): string {
  const parts: string[] = [section.heading, section.title];
  for (const block of section.blocks) parts.push(...blockText(block));

  if (section.num === '11' && flowcharts.length > 0) {
    for (const chart of flowcharts) {
      parts.push(chart.title);
      for (const node of chart.nodes) {
        if (node.branch) parts.push(node.branch);
        parts.push(node.text);
      }
    }
  }

  return parts.filter(Boolean).join(' ');
}

function pearlsAndTrapsText(module: StudioModule): string {
  const pearls = [...new Set(module.notes.flatMap((note) => [...(note.pearls ?? [])]))];
  const trapMap = new Map<string, { title: string; body?: string }>();
  for (const note of module.notes) {
    for (const trap of [...(note.trap ? [note.trap] : []), ...(note.traps ?? [])]) {
      if (!trapMap.has(trap.title)) trapMap.set(trap.title, trap);
    }
  }
  const traps = [...trapMap.values()].map((trap) => `${trap.title}${trap.body ? `: ${trap.body}` : ''}`);
  return [...pearls, ...traps].join(' ');
}

export function buildModuleOverviewEntry(
  module: StudioModule,
  number: number,
  overview?: ModuleOverview,
): SearchEntry {
  const moduleNumber = formatModuleNumber(number);
  const body = [
    module.shortTitle,
    module.summary,
    module.tagline ?? '',
    module.weightage,
    module.sourceTag,
    ...module.tags,
    overview?.description ?? '',
    ...(overview?.learningAreas ?? []),
    overview?.guideline ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return createEntry({
    id: `module:${module.id}`,
    kind: 'module',
    track: module.track,
    moduleId: module.id,
    moduleNumber,
    moduleTitle: module.title,
    title: module.title,
    context: `Module ${moduleNumber} · Module overview`,
    body,
    tab: 'notes',
  });
}

export function buildPearlsEntry(module: StudioModule, number: number): SearchEntry | null {
  const body = pearlsAndTrapsText(module);
  if (!body) return null;
  const moduleNumber = formatModuleNumber(number);
  return createEntry({
    id: `pearls:${module.id}`,
    kind: 'pearls',
    track: module.track,
    moduleId: module.id,
    moduleNumber,
    moduleTitle: module.title,
    title: 'Golden rules & examiner pearls',
    context: `Module ${moduleNumber} · ${module.shortTitle}`,
    body,
    sectionNum: 'pearls',
    tab: 'notes',
  });
}

export function buildFlashcardEntries(module: StudioModule, number: number): SearchEntry[] {
  const moduleNumber = formatModuleNumber(number);
  return module.flashcards.map((card) =>
    createEntry({
      id: `flashcard:${module.id}:${card.id}`,
      kind: 'flashcard',
      track: module.track,
      moduleId: module.id,
      moduleNumber,
      moduleTitle: module.title,
      title: card.front,
      context: `Module ${moduleNumber} · ${module.shortTitle} · Flashcard`,
      body: card.back,
      tab: 'flashcards',
    }),
  );
}

export function buildMcqEntries(module: StudioModule, number: number): SearchEntry[] {
  const moduleNumber = formatModuleNumber(number);
  return module.mcqs.map((mcq) => {
    const answer = mcq.options[mcq.answerIndex] ?? '';
    const body = [...mcq.options, `Answer: ${answer}`, mcq.explanation].join(' ');
    return createEntry({
      id: `mcq:${module.id}:${mcq.id}`,
      kind: 'mcq',
      track: module.track,
      moduleId: module.id,
      moduleNumber,
      moduleTitle: module.title,
      title: mcq.stem,
      context: `Module ${moduleNumber} · ${module.shortTitle} · MCQ`,
      body,
      tab: 'flashcards',
    });
  });
}

export function buildSectionEntries(
  module: StudioModule,
  number: number,
  finalModule: FinalModule | null,
  flowcharts: readonly ModuleFlowchart[] = [],
): SearchEntry[] {
  if (!finalModule) return [];
  const moduleNumber = formatModuleNumber(number);
  return finalModule.sections.map((section) =>
    createEntry({
      id: `section:${module.id}:${section.num}`,
      kind: 'section',
      track: module.track,
      moduleId: module.id,
      moduleNumber,
      moduleTitle: module.title,
      title: `${section.num}. ${section.title}`,
      context: `Module ${moduleNumber} · ${module.shortTitle}`,
      body: sectionPlainText(section, flowcharts),
      sectionNum: section.num,
      tab: 'notes',
    }),
  );
}

/** Overview, pearls, flashcards and MCQs — available synchronously from the bundle. */
export function buildBaseSearchEntries(
  modules: readonly StudioModule[],
  overviewFor: (moduleId: string) => ModuleOverview | undefined = () => undefined,
): SearchEntry[] {
  return modules.flatMap((module, index) => {
    const number = index + 1;
    const entries: SearchEntry[] = [buildModuleOverviewEntry(module, number, overviewFor(module.id))];
    const pearls = buildPearlsEntry(module, number);
    if (pearls) entries.push(pearls);
    entries.push(...buildFlashcardEntries(module, number));
    entries.push(...buildMcqEntries(module, number));
    return entries;
  });
}

export function buildModuleSearchEntries(
  module: StudioModule,
  number: number,
  finalModule: FinalModule | null,
  flowcharts: readonly ModuleFlowchart[] = [],
  overview?: ModuleOverview,
): SearchEntry[] {
  const entries: SearchEntry[] = [buildModuleOverviewEntry(module, number, overview)];
  const pearls = buildPearlsEntry(module, number);
  if (pearls) entries.push(pearls);
  entries.push(...buildSectionEntries(module, number, finalModule, flowcharts));
  entries.push(...buildFlashcardEntries(module, number));
  entries.push(...buildMcqEntries(module, number));
  return entries;
}

/** Deep link that opens the module (and, where relevant, the section or tab). */
export function searchEntryHref(entry: Pick<SearchEntry, 'track' | 'moduleId' | 'sectionNum' | 'tab'>): string {
  const base = entry.track === 'NEET_UG' ? '/track/ug' : '/track/pg';
  const params = new URLSearchParams();
  params.set('module', entry.moduleId);
  if (entry.sectionNum) params.set('section', entry.sectionNum);
  if (entry.tab) params.set('tab', entry.tab);
  return `${base}?${params.toString()}`;
}

export function matchesSearchText(text: string, query: string): boolean {
  const tokens = queryTokenList(query);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(text);
  return tokens.every((token) => haystack.includes(token));
}

function countOccurrences(haystack: string, needle: string, cap: number): number {
  let count = 0;
  let index = 0;
  while (count < cap) {
    const found = haystack.indexOf(needle, index);
    if (found === -1) break;
    count += 1;
    index = found + needle.length;
  }
  return count;
}

export function rankSearchEntries(entries: readonly SearchEntry[], query: string): RankedSearchEntry[] {
  const queryNorm = normalizeSearchText(query);
  if (!queryNorm) return [];
  const tokens = [...new Set(queryNorm.split(' '))];
  const ranked: RankedSearchEntry[] = [];

  for (const entry of entries) {
    const title = entry.titleNorm;
    const body = entry.bodyNorm;
    const haystack = `${title} ${body}`;
    if (!tokens.every((token) => haystack.includes(token))) continue;

    let score = KIND_WEIGHT[entry.kind] ?? 0;
    if (title === queryNorm) score += 200;
    else if (title.startsWith(queryNorm)) score += 120;
    else if (title.includes(queryNorm)) score += 80;
    /* An exact phrase hit is a stronger signal than scattered token repeats,
       especially for long queries such as a flowchart title. */
    if (body.includes(queryNorm)) score += 80 + Math.min(tokens.length, 8) * 10;

    for (const token of tokens) {
      if (title.includes(token)) score += 32;
      score += Math.min(countOccurrences(body, token, 8), 8) * 3;
    }

    ranked.push({ entry, score });
  }

  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      KIND_TIE_BREAK[a.entry.kind] - KIND_TIE_BREAK[b.entry.kind] ||
      a.entry.moduleNumber.localeCompare(b.entry.moduleNumber) ||
      a.entry.title.localeCompare(b.entry.title) ||
      a.entry.id.localeCompare(b.entry.id),
  );
  return ranked;
}

function normalizedWithMap(text: string): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  for (let index = 0; index < text.length; index += 1) {
    const folded = text[index]
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const char of folded) {
      if (/[a-z0-9]/.test(char)) {
        norm += char;
        map.push(index);
      } else if (norm.length > 0 && !norm.endsWith(' ')) {
        norm += ' ';
        map.push(index);
      }
    }
  }
  while (norm.endsWith(' ')) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trimEnd()}…`;
}

export function buildSnippet(body: string, query: string, maxLength = 190): string {
  const cleanBody = body.replace(/\s+/g, ' ').trim();
  if (!cleanBody) return '';
  const queryNorm = normalizeSearchText(query);
  if (!queryNorm) return truncateText(cleanBody, maxLength);

  const tokens = [...new Set(queryNorm.split(' '))];
  const { norm, map } = normalizedWithMap(cleanBody);
  let matchIndex = norm.indexOf(queryNorm);
  if (matchIndex < 0) {
    for (const token of tokens) {
      const at = norm.indexOf(token);
      if (at >= 0 && (matchIndex < 0 || at < matchIndex)) matchIndex = at;
    }
  }
  if (matchIndex < 0 || map.length === 0) return truncateText(cleanBody, maxLength);

  const originalPosition = map[Math.min(matchIndex, map.length - 1)] ?? 0;
  let start = Math.max(0, originalPosition - Math.floor(maxLength * 0.35));
  let end = Math.min(cleanBody.length, start + maxLength);
  if (start > 0) {
    const space = cleanBody.indexOf(' ', start);
    if (space >= 0 && space < originalPosition) start = space + 1;
  }
  if (end < cleanBody.length) {
    const space = cleanBody.lastIndexOf(' ', end);
    if (space > originalPosition) end = space;
  }

  let snippet = cleanBody.slice(start, end).trim();
  if (start > 0) snippet = `…${snippet}`;
  if (end < cleanBody.length) snippet = `${snippet}…`;
  return snippet;
}

export function searchEntries(
  entries: readonly SearchEntry[],
  query: string,
  limit = 20,
): SearchResult[] {
  return rankSearchEntries(entries, query)
    .slice(0, limit)
    .map(({ entry, score }) => ({ entry, score, snippet: buildSnippet(entry.body, query) }));
}

/* --------------------------------------------------- closest-match fallback --
 * Exact search requires every token to match. When that returns nothing, the
 * palette falls back to this lighter-weight matching: first repair clinical
 * misspellings against the indexed vocabulary (Damerau-Levenshtein), then
 * allow a partial match over the meaningful query terms. A term that is
 * completely unknown to the corpus blocks the fallback for that query, so
 * nonsense like "Martian fever" cannot drift into unrelated results.
 */

export interface ClosestSearchResult {
  results: SearchResult[];
  /** Repaired query when one or more terms were spell-corrected; otherwise null. */
  correctedQuery: string | null;
}

interface SearchVocabulary {
  frequency: Map<string, number>;
  byLength: Map<number, string[]>;
}

const searchVocabularyCache = new WeakMap<readonly SearchEntry[], SearchVocabulary>();

const CLOSEST_STOP_WORDS = new Set([
  'a',
  'about',
  'after',
  'all',
  'also',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'because',
  'been',
  'before',
  'being',
  'between',
  'both',
  'but',
  'by',
  'can',
  'could',
  'did',
  'do',
  'does',
  'doing',
  'for',
  'from',
  'had',
  'has',
  'have',
  'having',
  'he',
  'her',
  'here',
  'hers',
  'him',
  'his',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'me',
  'my',
  'no',
  'nor',
  'not',
  'of',
  'on',
  'once',
  'only',
  'or',
  'other',
  'our',
  'out',
  'over',
  'own',
  'please',
  'she',
  'should',
  'so',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'theirs',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'to',
  'too',
  'under',
  'until',
  'up',
  'very',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'whom',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
  'yours',
]);

/** Generic question framing — useful for exact search, noise for partial matching. */
const CLOSEST_FILLER_WORDS = new Set([
  'adverse',
  'approach',
  'best',
  'briefly',
  'cause',
  'causes',
  'choice',
  'class',
  'classification',
  'clinical',
  'complication',
  'complications',
  'contraindication',
  'contraindications',
  'current',
  'define',
  'definition',
  'describe',
  'diagnosis',
  'difference',
  'discuss',
  'dose',
  'doses',
  'dosing',
  'drug',
  'effect',
  'effects',
  'evidence',
  'explain',
  'feature',
  'features',
  'first',
  'give',
  'guideline',
  'guidelines',
  'indication',
  'indications',
  'investigation',
  'investigations',
  'latest',
  'line',
  'management',
  'new',
  'overview',
  'pathophysiology',
  'presentation',
  'prevention',
  'prognosis',
  'protocol',
  'recent',
  'regimen',
  'role',
  'side',
  'sign',
  'signs',
  'stage',
  'stages',
  'symptom',
  'symptoms',
  'tell',
  'therapy',
  'treatment',
  'type',
  'types',
  'update',
  'updated',
  'use',
  'used',
  'uses',
  'versus',
  'vs',
]);

function getSearchVocabulary(entries: readonly SearchEntry[]): SearchVocabulary {
  const cached = searchVocabularyCache.get(entries);
  if (cached) return cached;

  const frequency = new Map<string, number>();
  for (const entry of entries) {
    const seen = new Set<string>();
    for (const text of [entry.titleNorm, entry.bodyNorm]) {
      for (const word of text.split(' ')) {
        if (!word || seen.has(word)) continue;
        seen.add(word);
        frequency.set(word, (frequency.get(word) ?? 0) + 1);
      }
    }
  }

  const byLength = new Map<number, string[]>();
  for (const word of frequency.keys()) {
    const bucket = byLength.get(word.length);
    if (bucket) bucket.push(word);
    else byLength.set(word.length, [word]);
  }

  const vocabulary = { frequency, byLength };
  searchVocabularyCache.set(entries, vocabulary);
  return vocabulary;
}

function maxTokenEditDistance(length: number): number {
  if (length <= 2) return 0;
  /* Short/medium terms get a single edit (typo/transposition). Two edits are
     reserved for longer clinical words where they cannot drift onto an
     unrelated short common word (e.g. "martian" -> "partial"). */
  if (length <= 8) return 1;
  if (length <= 13) return 2;
  return 3;
}

/** Optimal-string-alignment Damerau-Levenshtein, bounded to `maxDistance`. */
function boundedDamerauLevenshtein(a: string, b: string, maxDistance: number): number {
  const aLength = a.length;
  const bLength = b.length;
  if (Math.abs(aLength - bLength) > maxDistance) return maxDistance + 1;
  if (a === b) return 0;

  let prevPrev = new Array<number>(bLength + 1).fill(0);
  let prev = Array.from({ length: bLength + 1 }, (_, index) => index);

  for (let i = 1; i <= aLength; i += 1) {
    const current = new Array<number>(bLength + 1).fill(0);
    current[0] = i;
    for (let j = 1; j <= bLength; j += 1) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1;
      let distance = Math.min(
        prev[j] + 1,
        current[j - 1] + 1,
        prev[j - 1] + substitutionCost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        distance = Math.min(distance, prevPrev[j - 2] + 1);
      }
      current[j] = distance;
    }
    prevPrev = prev;
    prev = current;
  }

  return prev[bLength] <= maxDistance ? prev[bLength] : maxDistance + 1;
}

function findClosestWord(token: string, vocabulary: SearchVocabulary): string {
  if (vocabulary.frequency.has(token)) return token;
  const maxDistance = maxTokenEditDistance(token.length);
  if (maxDistance === 0) return token;

  let bestWord = token;
  let bestDistance = maxDistance + 1;
  let bestFrequency = -1;

  for (
    let length = Math.max(1, token.length - maxDistance);
    length <= token.length + maxDistance;
    length += 1
  ) {
    const bucket = vocabulary.byLength.get(length);
    if (!bucket) continue;
    for (const word of bucket) {
      const distance = boundedDamerauLevenshtein(token, word, maxDistance);
      if (distance > maxDistance) continue;
      const frequency = vocabulary.frequency.get(word) ?? 0;
      if (
        distance < bestDistance ||
        (distance === bestDistance && frequency > bestFrequency) ||
        (distance === bestDistance &&
          frequency === bestFrequency &&
          word.localeCompare(bestWord) < 0)
      ) {
        bestWord = word;
        bestDistance = distance;
        bestFrequency = frequency;
      }
    }
  }

  return bestWord;
}

function correctSearchTokens(
  tokens: readonly string[],
  vocabulary: SearchVocabulary,
): { tokens: string[]; changed: boolean } {
  let changed = false;
  const corrected = tokens.map((token) => {
    const next = findClosestWord(token, vocabulary);
    if (next !== token) changed = true;
    return next;
  });
  return { tokens: corrected, changed };
}

function meaningfulClosestTokens(tokens: readonly string[]): string[] {
  const filtered = tokens.filter(
    (token) =>
      token.length > 0 &&
      !CLOSEST_STOP_WORDS.has(token) &&
      !CLOSEST_FILLER_WORDS.has(token),
  );
  const unique = [...new Set(filtered)];
  return unique.length > 0 ? unique : [...new Set(tokens)];
}

export function searchClosestEntries(
  entries: readonly SearchEntry[],
  query: string,
  limit = 20,
): ClosestSearchResult {
  const queryNorm = normalizeSearchText(query);
  if (!queryNorm || entries.length === 0) {
    return { results: [], correctedQuery: null };
  }

  const rawTokens = [...new Set(queryNorm.split(' '))];
  const vocabulary = getSearchVocabulary(entries);
  const corrected = correctSearchTokens(rawTokens, vocabulary);
  const correctedQuery = corrected.changed ? corrected.tokens.join(' ') : null;

  /* First choice: exact search on the spell-repaired query. */
  if (correctedQuery) {
    const repairedExact = rankSearchEntries(entries, correctedQuery);
    if (repairedExact.length > 0) {
      return {
        correctedQuery,
        results: repairedExact
          .slice(0, limit)
          .map(({ entry, score }) => ({
            entry,
            score,
            snippet: buildSnippet(entry.body, correctedQuery),
          })),
      };
    }
  }

  /* Next choice: partial match over meaningful terms, weighted by rarity. */
  const coreTokens = meaningfulClosestTokens(corrected.tokens);
  const matchedCounts = new Map<string, number>(coreTokens.map((token) => [token, 0]));

  const scanned = entries.map((entry) => {
    const haystack = `${entry.titleNorm} ${entry.bodyNorm}`;
    const matched = coreTokens.filter((token) => haystack.includes(token));
    for (const token of matched) {
      matchedCounts.set(token, (matchedCounts.get(token) ?? 0) + 1);
    }
    return { entry, matched };
  });

  /* An unknown substantive term means we cannot honestly say we have a close match. */
  if (coreTokens.some((token) => (matchedCounts.get(token) ?? 0) === 0)) {
    return { results: [], correctedQuery: null };
  }

  const entryCount = entries.length;
  const tokenWeights = new Map<string, number>();
  let totalWeight = 0;
  for (const token of coreTokens) {
    const documentFrequency = matchedCounts.get(token) ?? 0;
    const weight = Math.log((entryCount + 1) / (documentFrequency + 1)) + 1;
    tokenWeights.set(token, weight);
    totalWeight += weight;
  }

  const phrase = corrected.tokens.join(' ');
  const snippetQuery = correctedQuery ?? queryNorm;
  const ranked: RankedSearchEntry[] = [];

  for (const { entry, matched } of scanned) {
    if (matched.length === 0) continue;
    const matchedWeight = matched.reduce(
      (sum, token) => sum + (tokenWeights.get(token) ?? 0),
      0,
    );
    const coverage = totalWeight > 0 ? matchedWeight / totalWeight : 0;
    if (coverage < 0.5) continue;

    const title = entry.titleNorm;
    const body = entry.bodyNorm;
    const haystack = `${title} ${body}`;
    let score = KIND_WEIGHT[entry.kind] ?? 0;
    score += coverage * 100 + matchedWeight * 8 + matched.length * 10;
    if (title.includes(phrase)) score += 55;
    else if (haystack.includes(phrase)) score += 35;
    for (const token of matched) {
      if (title.includes(token)) score += 18;
      score += Math.min(countOccurrences(body, token, 6), 6) * 2;
    }
    ranked.push({ entry, score });
  }

  ranked.sort(
    (a, b) =>
      b.score - a.score ||
      KIND_TIE_BREAK[a.entry.kind] - KIND_TIE_BREAK[b.entry.kind] ||
      a.entry.moduleNumber.localeCompare(b.entry.moduleNumber) ||
      a.entry.title.localeCompare(b.entry.title) ||
      a.entry.id.localeCompare(b.entry.id),
  );

  return {
    correctedQuery,
    results: ranked.slice(0, limit).map(({ entry, score }) => ({
      entry,
      score,
      snippet: buildSnippet(entry.body, snippetQuery),
    })),
  };
}
