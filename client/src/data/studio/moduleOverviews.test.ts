import { describe, expect, it } from 'vitest';
import { STUDIO_MODULES } from '@/data/studio/registry';
import { MODULE_OVERVIEWS, overviewForModule } from '@/data/studio/moduleOverviews';

const pgModules = STUDIO_MODULES.filter((module) => module.track === 'NEET_PG');
const wordCount = (text: string) => text.trim().split(/\s+/).length;
const sentenceCount = (text: string) => (text.match(/[.!?]+(?=\s|$)/g) ?? []).length;

describe('module overviews', () => {
  it('covers every PG module and nothing else', () => {
    const ids = pgModules.map((module) => module.id).sort();
    expect(Object.keys(MODULE_OVERVIEWS).sort()).toEqual(ids);
    expect(pgModules).toHaveLength(41);
  });

  it.each(pgModules.map((module) => [module.id, module.shortTitle] as const))(
    '%s has a concise overview with 3-5 learning areas',
    (id) => {
      const overview = overviewForModule(id);
      expect(overview).toBeDefined();
      if (!overview) return;
      expect(wordCount(overview.description)).toBeGreaterThanOrEqual(35);
      expect(wordCount(overview.description)).toBeLessThanOrEqual(60);
      expect(sentenceCount(overview.description)).toBeLessThanOrEqual(3);
      expect(overview.learningAreas.length).toBeGreaterThanOrEqual(3);
      expect(overview.learningAreas.length).toBeLessThanOrEqual(5);
      expect(overview.guideline.trim().length).toBeGreaterThan(0);
      expect(overview.guideline.length).toBeLessThanOrEqual(80);
    },
  );

  it('does not reuse generic descriptions or learning-area lists', () => {
    const descriptions = Object.values(MODULE_OVERVIEWS).map((entry) => entry.description);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    const areaSets = Object.values(MODULE_OVERVIEWS).map((entry) => entry.learningAreas.join('|'));
    expect(new Set(areaSets).size).toBe(areaSets.length);
  });
});
