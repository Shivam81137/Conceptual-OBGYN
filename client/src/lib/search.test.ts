import { beforeAll, describe, expect, it } from 'vitest';
import { modulesForTrack } from '@/data/studio';
import { MODULE_FLOWCHARTS } from '@/data/studio/moduleFlowcharts';
import { overviewForModule } from '@/data/studio/moduleOverviews';
import { fetchFinalModule, type FinalModule } from '@/lib/finalModule';
import {
  buildModuleSearchEntries,
  buildSnippet,
  formatModuleNumber,
  normalizeSearchText,
  rankSearchEntries,
  searchClosestEntries,
  searchEntries,
  searchEntryHref,
  type SearchEntry,
} from '@/lib/search';

function makeEntry(input: { id: string; title: string; body: string }): SearchEntry {
  return {
    id: input.id,
    kind: 'section',
    track: 'NEET_PG',
    moduleId: 'test-module',
    moduleNumber: '99',
    moduleTitle: 'Test module',
    title: input.title,
    context: 'Module 99 · Test',
    body: input.body,
    tab: 'notes',
    titleNorm: normalizeSearchText(input.title),
    bodyNorm: normalizeSearchText(input.body),
  };
}

const pgModules = modulesForTrack('NEET_PG');

describe('module search index', () => {
  let entries: SearchEntry[] = [];
  let finalModules: Array<FinalModule | null> = [];

  beforeAll(async () => {
    finalModules = await Promise.all(pgModules.map((_, index) => fetchFinalModule(index + 1)));
    entries = pgModules.flatMap((module, index) => {
      const number = index + 1;
      return buildModuleSearchEntries(
        module,
        number,
        finalModules[index],
        MODULE_FLOWCHARTS[formatModuleNumber(number)] ?? [],
        overviewForModule(module.id),
      );
    });
  });

  it('indexes all 40 modules, their 11 sections and their active-recall content', () => {
    expect(pgModules).toHaveLength(40);
    expect(entries.filter((entry) => entry.kind === 'module')).toHaveLength(40);
    expect(entries.filter((entry) => entry.kind === 'section')).toHaveLength(40 * 11);
    expect(entries.filter((entry) => entry.kind === 'flashcard').length).toBeGreaterThan(0);
    expect(entries.filter((entry) => entry.kind === 'mcq').length).toBeGreaterThan(0);
    expect(entries.filter((entry) => entry.kind === 'pearls').length).toBe(40);
  });

  it('finds every module from its title and returns the matching module overview first', () => {
    for (const module of pgModules) {
      const results = rankSearchEntries(entries, module.title);
      expect(results.length, module.title).toBeGreaterThan(0);
      expect(results[0].entry.moduleId, module.title).toBe(module.id);
      expect(results[0].entry.kind, module.title).toBe('module');
    }
  });

  it('finds note content in every one of the 40 modules', () => {
    const sectionEntries = entries.filter((entry) => entry.kind === 'section');
    const tokensByModule = new Map<string, Set<string>>();
    const moduleFrequency = new Map<string, number>();

    for (const entry of sectionEntries) {
      let set = tokensByModule.get(entry.moduleId);
      if (!set) {
        set = new Set();
        tokensByModule.set(entry.moduleId, set);
      }
      for (const token of entry.bodyNorm.split(' ')) {
        if (token.length < 8 || !/^[a-z]+$/.test(token)) continue;
        if (set.has(token)) continue;
        set.add(token);
        moduleFrequency.set(token, (moduleFrequency.get(token) ?? 0) + 1);
      }
    }

    for (const module of pgModules) {
      const tokens = [...(tokensByModule.get(module.id) ?? [])];
      const uniqueToken = tokens.find((token) => moduleFrequency.get(token) === 1);
      expect(uniqueToken, `unique content token for ${module.title}`).toBeTruthy();
      const results = rankSearchEntries(entries, uniqueToken as string);
      expect(
        results.some((result) => result.entry.moduleId === module.id && result.entry.kind === 'section'),
        `${module.title} via "${uniqueToken}"`,
      ).toBe(true);
    }
  });

  it('matches multi-word clinical queries across sections and produces highlighted-ready snippets', () => {
    const results = searchEntries(entries, 'IgG avidity', 10);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].entry.moduleId).toBe('pg-torch-infections');
    const sectionHit = results.find((result) => result.entry.kind === 'section');
    expect(sectionHit).toBeDefined();
    expect(sectionHit?.snippet.toLowerCase()).toContain('igg avidity');

    const pas = searchEntries(entries, 'placenta accreta spectrum', 10);
    expect(pas[0].entry.moduleId).toBe('pg-mod-03-placenta-praevia-pas');
    expect(pas.some((result) => result.entry.kind === 'section' && result.snippet.length > 0)).toBe(true);
  });

  it('requires every query token to match and returns no results for nonsense', () => {
    expect(searchEntries(entries, 'TORCH zzz-not-present')).toEqual([]);
    expect(searchEntries(entries, 'zzzznotarealterm')).toEqual([]);
  });

  it('tolerates clinical typos and returns the corrected query for closest matches', () => {
    const typo = searchClosestEntries(entries, 'preeclamsia');
    expect(typo.correctedQuery).toBe('preeclampsia');
    expect(typo.results.length).toBeGreaterThan(0);
    expect(
      typo.results.some((result) =>
        `${result.entry.titleNorm} ${result.entry.bodyNorm}`.includes('preeclampsia'),
      ),
    ).toBe(true);

    const multi = searchClosestEntries(entries, 'mangnesium sulfat');
    expect(multi.correctedQuery).toBe('magnesium sulfate');
    expect(multi.results.length).toBeGreaterThan(0);
    expect(multi.results[0].entry.bodyNorm).toContain('magnesium sulfate');

    const transposed = searchClosestEntries(entries, 'endometrosis');
    expect(transposed.correctedQuery).toBe('endometriosis');
    expect(transposed.results.length).toBeGreaterThan(0);
  });

  it('falls back to partial closest matches when query framing words are absent', () => {
    const sample = [
      makeEntry({
        id: 'eclampsia',
        title: 'Eclampsia management',
        body: 'Magnesium sulfate infusion for seizure prophylaxis and blood pressure control.',
      }),
      makeEntry({
        id: 'unrelated',
        title: 'Ovarian cyst',
        body: 'Simple adnexal cyst follow-up with ultrasound.',
      }),
    ];

    const closest = searchClosestEntries(sample, 'drug of choice for eclampsia');
    expect(closest.correctedQuery).toBeNull();
    expect(closest.results.map((result) => result.entry.id)).toEqual(['eclampsia']);
  });

  it('keeps nonsense and unknown conditions empty in closest matching', () => {
    expect(searchClosestEntries(entries, 'zzzznotarealterm').results).toEqual([]);
    expect(searchClosestEntries(entries, 'TORCH zzz-not-present').results).toEqual([]);
    expect(searchClosestEntries(entries, 'management of Martian fever').results).toEqual([]);
  });

  it('searches curated Section 11 flowchart text', () => {
    const chartTitle = MODULE_FLOWCHARTS['01'][0].title;
    const results = searchEntries(entries, chartTitle, 5);
    expect(results[0].entry.moduleId).toBe('pg-torch-infections');
    expect(results[0].entry.sectionNum).toBe('11');
  });

  it('searches flashcards and MCQs and deep-links to the flashcards tab', () => {
    const module = pgModules[0];
    const card = module.flashcards[0];
    const cardHits = rankSearchEntries(entries, card.front);
    expect(
      cardHits.some(
        (hit) =>
          hit.entry.kind === 'flashcard' &&
          hit.entry.moduleId === module.id &&
          hit.entry.title === card.front,
      ),
    ).toBe(true);

    const mcq = module.mcqs[0];
    const mcqHits = rankSearchEntries(entries, mcq.stem);
    expect(
      mcqHits.some(
        (hit) => hit.entry.kind === 'mcq' && hit.entry.moduleId === module.id && hit.entry.title === mcq.stem,
      ),
    ).toBe(true);

    const href = searchEntryHref({
      track: module.track,
      moduleId: module.id,
      tab: 'flashcards',
    });
    expect(href).toBe(`/track/pg?module=${module.id}&tab=flashcards`);
  });

  it('builds section deep links that open the module at the matched section', () => {
    const section = entries.find(
      (entry) => entry.kind === 'section' && entry.moduleId === 'pg-torch-infections' && entry.sectionNum === '02',
    );
    expect(section).toBeDefined();
    expect(
      searchEntryHref({
        track: 'NEET_PG',
        moduleId: section?.moduleId ?? '',
        sectionNum: section?.sectionNum,
        tab: section?.tab ?? 'notes',
      }),
    ).toBe('/track/pg?module=pg-torch-infections&section=02&tab=notes');
  });

  it('normalises case, hyphens and punctuation for matching', () => {
    expect(normalizeSearchText('  Beta-blocker:  MgSO4 / HbA1c  ')).toBe('beta blocker mgso4 hba1c');
    expect(normalizeSearchText('Pré-éclampsie')).toBe('pre eclampsie');
    expect(buildSnippet('Alpha beta-gamma delta epsilon zeta eta theta', 'beta gamma', 40)).toContain('beta-gamma');
  });
});
