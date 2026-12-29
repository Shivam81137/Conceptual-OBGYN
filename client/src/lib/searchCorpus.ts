import { modulesForTrack } from '@/data/studio';
import { MODULE_FLOWCHARTS } from '@/data/studio/moduleFlowcharts';
import { overviewForModule } from '@/data/studio/moduleOverviews';
import { fetchFinalModule } from '@/lib/finalModule';
import {
  buildBaseSearchEntries,
  buildSectionEntries,
  formatModuleNumber,
  type SearchEntry,
} from '@/lib/search';

/**
 * Runtime assembly of the search corpus.
 * ---------------------------------------------------------------------------
 * Base entries (module overviews, pearls/traps, flashcards, MCQs) ship in the
 * main bundle and are ready immediately. The 11 finalized note sections per
 * module are loaded through the same per-module chunks that render the notes,
 * cached in memory, and merged as soon as they arrive. Repeated palette opens
 * reuse both lists without any new work.
 */

let baseEntriesCache: SearchEntry[] | null = null;

export function getBaseSearchEntries(): SearchEntry[] {
  if (!baseEntriesCache) {
    baseEntriesCache = buildBaseSearchEntries(modulesForTrack('NEET_PG'), overviewForModule);
  }
  return baseEntriesCache;
}

export interface SectionSearchLoadResult {
  entries: SearchEntry[];
  loaded: number;
  failed: number;
  total: number;
}

let sectionEntriesCache: SearchEntry[] | null = null;
let pendingSectionLoad: Promise<SectionSearchLoadResult> | null = null;

export function peekSectionSearchEntries(): SearchEntry[] | null {
  return sectionEntriesCache;
}

export function loadSectionSearchEntries(): Promise<SectionSearchLoadResult> {
  if (sectionEntriesCache) {
    return Promise.resolve({
      entries: sectionEntriesCache,
      loaded: modulesForTrack('NEET_PG').length,
      failed: 0,
      total: modulesForTrack('NEET_PG').length,
    });
  }
  if (pendingSectionLoad) return pendingSectionLoad;

  const modules = modulesForTrack('NEET_PG');
  const total = modules.length;

  pendingSectionLoad = Promise.all(
    modules.map(async (module, index) => {
      const number = index + 1;
      const finalModule = await fetchFinalModule(number);
      if (!finalModule) {
        return { entries: [] as SearchEntry[], loaded: 0, failed: 1 };
      }
      const flowcharts = MODULE_FLOWCHARTS[formatModuleNumber(number)] ?? [];
      return {
        entries: buildSectionEntries(module, number, finalModule, flowcharts),
        loaded: 1,
        failed: 0,
      };
    }),
  )
    .then((results) => {
      const entries = results.flatMap((result) => result.entries);
      const loaded = results.reduce((sum, result) => sum + result.loaded, 0);
      const failed = results.reduce((sum, result) => sum + result.failed, 0);
      if (failed === 0) sectionEntriesCache = entries;
      pendingSectionLoad = null;
      return { entries, loaded, failed, total };
    })
    .catch((error: unknown) => {
      pendingSectionLoad = null;
      throw error;
    });

  return pendingSectionLoad;
}
