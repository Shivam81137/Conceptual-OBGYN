import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXTRA_PRACTICE_COUNTS, type PracticeBank } from './practiceBank';
import { modulesForTrack } from './registry';

const root = join(__dirname, '..', '..', '..', '..');
const MODULE_IDS = Array.from({ length: 45 }, (_, i) => String(i + 1).padStart(2, '0'));
const pgModules = modulesForTrack('NEET_PG');

function loadBank(num: string): PracticeBank {
  return JSON.parse(
    readFileSync(join(root, 'client', 'src', 'data', 'practice-bank', `practice-${num}.json`), 'utf8'),
  ) as PracticeBank;
}

const normalizeText = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const numericTokens = (s: string): string[] =>
  (s.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? []).map((token) => String(Number.parseFloat(token)));

function jaccard(a: string, b: string): number {
  const setA = new Set(normalizeText(a).split(' ').filter(Boolean));
  const setB = new Set(normalizeText(b).split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  const intersection = [...setA].filter((token) => setB.has(token)).length;
  return intersection / (setA.size + setB.size - intersection);
}

describe('practiceBank', () => {
  it('adds at least 15 flashcards and 15 MCQs to every PG module (merged >=30 / >=25)', () => {
    expect(pgModules.length).toBe(45);
    let totalCards = 0;
    let totalMcqs = 0;
    MODULE_IDS.forEach((num, index) => {
      const bank = loadBank(num);
      const module = pgModules[index];
      expect(bank.module, `module ${num} bank id`).toBe(num);
      expect(bank.flashcards.length, `module ${num} extra flashcards`).toBeGreaterThanOrEqual(15);
      expect(bank.mcqs.length, `module ${num} extra MCQs`).toBeGreaterThanOrEqual(15);
      expect(EXTRA_PRACTICE_COUNTS[num], `module ${num} static counts`).toEqual({
        flashcards: bank.flashcards.length,
        mcqs: bank.mcqs.length,
      });
      expect(module.flashcards.length + bank.flashcards.length).toBeGreaterThanOrEqual(30);
      expect(module.mcqs.length + bank.mcqs.length).toBeGreaterThanOrEqual(25);
      totalCards += module.flashcards.length + bank.flashcards.length;
      totalMcqs += module.mcqs.length + bank.mcqs.length;
    });
    expect(totalCards).toBeGreaterThanOrEqual(1350);
    expect(totalMcqs).toBeGreaterThanOrEqual(1125);
  });

  it('has schema-valid items with unique ids and valid source sections', () => {
    const index = JSON.parse(
      readFileSync(join(root, 'client', 'src', 'data', 'final-modules', 'index.json'), 'utf8'),
    ) as { num: string; sections: { num: string }[] }[];
    const sectionsByNum = new Map(index.map((m) => [m.num, new Set(m.sections.map((s) => s.num))]));

    MODULE_IDS.forEach((num, moduleIndex) => {
      const bank = loadBank(num);
      const module = pgModules[moduleIndex];
      const ids = new Set<string>([
        ...module.flashcards.map((card) => card.id),
        ...module.mcqs.map((mcq) => mcq.id),
      ]);
      for (const card of bank.flashcards) {
        expect(card.id, `module ${num} card id`).toMatch(new RegExp(`^pg${num}-xf\\d{2}$`));
        expect(ids.has(card.id), `module ${num} duplicate id ${card.id}`).toBe(false);
        ids.add(card.id);
        expect(card.front.trim().length, `module ${num} ${card.id} front`).toBeGreaterThan(10);
        expect(card.front.length).toBeLessThanOrEqual(320);
        expect(card.back.trim().length, `module ${num} ${card.id} back`).toBeGreaterThan(20);
        expect(card.back.length).toBeLessThanOrEqual(600);
        expect(sectionsByNum.get(num)?.has(card.sourceSection), `module ${num} ${card.id} section`).toBe(true);
      }
      for (const mcq of bank.mcqs) {
        expect(mcq.id, `module ${num} mcq id`).toMatch(new RegExp(`^pg${num}-xq\\d{2}$`));
        expect(ids.has(mcq.id), `module ${num} duplicate id ${mcq.id}`).toBe(false);
        ids.add(mcq.id);
        expect(mcq.stem.trim().length, `module ${num} ${mcq.id} stem`).toBeGreaterThan(15);
        expect(mcq.stem.length).toBeLessThanOrEqual(320);
        expect(mcq.options.length, `module ${num} ${mcq.id} options`).toBe(4);
        expect(new Set(mcq.options.map(normalizeText)).size, `module ${num} ${mcq.id} distinct options`).toBe(4);
        for (const option of mcq.options) {
          expect(option.trim().length).toBeGreaterThan(0);
          expect(option.length).toBeLessThanOrEqual(180);
        }
        expect(mcq.answerIndex).toBeGreaterThanOrEqual(0);
        expect(mcq.answerIndex).toBeLessThanOrEqual(3);
        expect(mcq.explanation.trim().length, `module ${num} ${mcq.id} explanation`).toBeGreaterThan(30);
        expect(mcq.explanation.length).toBeLessThanOrEqual(600);
        expect(sectionsByNum.get(num)?.has(mcq.sourceSection), `module ${num} ${mcq.id} section`).toBe(true);
      }
    });
  });

  it('balances answer positions and includes case-based vignettes in every module', () => {
    for (const num of MODULE_IDS) {
      const bank = loadBank(num);
      const distribution = [0, 0, 0, 0];
      for (const mcq of bank.mcqs) distribution[mcq.answerIndex] += 1;
      for (const count of distribution) {
        expect(count, `module ${num} answer distribution ${distribution}`).toBeGreaterThanOrEqual(2);
        expect(count, `module ${num} answer distribution ${distribution}`).toBeLessThanOrEqual(
          Math.floor(bank.mcqs.length / 2),
        );
      }
      const caseBased = bank.mcqs.filter((mcq) => mcq.caseBased).length;
      expect(caseBased, `module ${num} case-based MCQs`).toBeGreaterThanOrEqual(6);
      const negative = bank.mcqs.filter((mcq) => /\b(EXCEPT|NOT)\b/.test(mcq.stem)).length;
      expect(negative, `module ${num} negative stems`).toBeLessThanOrEqual(2);
    }
  });

  it('has no duplicate or near-duplicate fronts/stems vs existing items', () => {
    MODULE_IDS.forEach((num, moduleIndex) => {
      const bank = loadBank(num);
      const module = pgModules[moduleIndex];
      const existingFronts = module.flashcards.map((card) => card.front);
      const existingStems = module.mcqs.map((mcq) => mcq.stem);
      const seenFronts = new Set(existingFronts.map(normalizeText));
      for (const card of bank.flashcards) {
        expect(seenFronts.has(normalizeText(card.front)), `module ${num} duplicate front ${card.id}`).toBe(false);
        seenFronts.add(normalizeText(card.front));
        for (const existing of existingFronts) {
          expect(jaccard(card.front, existing), `module ${num} near-duplicate front ${card.id}`).toBeLessThan(0.9);
        }
      }
      const seenStems = new Set(existingStems.map(normalizeText));
      for (const mcq of bank.mcqs) {
        expect(seenStems.has(normalizeText(mcq.stem)), `module ${num} duplicate stem ${mcq.id}`).toBe(false);
        seenStems.add(normalizeText(mcq.stem));
        for (const existing of existingStems) {
          expect(jaccard(mcq.stem, existing), `module ${num} near-duplicate stem ${mcq.id}`).toBeLessThan(0.9);
        }
      }
    });
  });

  it('only uses numeric values that appear in the module source text', () => {
    for (const num of MODULE_IDS) {
      const sourceTokens = new Set(
        numericTokens(
          readFileSync(join(root, 'client', 'src', 'data', 'final-modules', `module-${num}.json`), 'utf8'),
        ),
      );
      const bank = loadBank(num);
      const texts = [
        ...bank.flashcards.flatMap((card) => [card.front, card.back]),
        ...bank.mcqs.flatMap((mcq) => [mcq.stem, ...mcq.options, mcq.explanation]),
      ];
      for (const text of texts) {
        for (const token of new Set(numericTokens(text))) {
          expect(sourceTokens.has(token), `module ${num} numeric token ${token} in "${text.slice(0, 80)}"`).toBe(true);
        }
      }
    }
  });
});
