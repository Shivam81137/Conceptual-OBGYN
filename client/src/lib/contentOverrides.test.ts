import { describe, expect, it } from 'vitest';
import type { StudioModule } from '@/data/studio';
import { applyIndexEntry, applyModuleOverride } from './contentOverrides';

const module: StudioModule = {
  id: 'm1',
  track: 'NEET_PG',
  title: 'Original title',
  shortTitle: 'Original short',
  summary: 'Original summary that is long enough to read.',
  tagline: 'Original tagline',
  highYield: true,
  weightage: 'High yield',
  durationMinutes: 20,
  tags: ['hbv'],
  sourceTag: 'SMFM Consult #69',
  updatedAtISO: '2026-01-01T00:00:00.000Z',
  notes: [
    {
      id: 's1',
      heading: 'Section one',
      intro: 'Intro one',
      bullets: ['bullet one', 'bullet two'],
      table: { head: ['H1', 'H2'], rows: [['r1c1', 'r1c2']] },
      code: { label: 'Algorithm', language: 'mermaid', source: 'graph TD' },
      diagram: [{ kind: 'hsv-perinatal-suppression', title: 'Figure' }],
    },
    { id: 's2', heading: 'Section two', pearls: ['pearl one'] },
  ],
  flashcards: [
    { id: 'c1', front: 'Front 1', back: 'Back 1' },
    { id: 'c2', front: 'Front 2', back: 'Back 2' },
  ],
  mcqs: [
    { id: 'q1', stem: 'Stem', options: ['A', 'B', 'C', 'D'], answerIndex: 0, explanation: 'Because.' },
  ],
};

describe('applyIndexEntry', () => {
  it('replaces only the fields the entry carries', () => {
    const next = applyIndexEntry(module, {
      title: 'Edited title',
      summary: 'Edited summary',
      updatedAtISO: '2026-02-02T00:00:00.000Z',
    });

    expect(next.title).toBe('Edited title');
    expect(next.summary).toBe('Edited summary');
    expect(next.updatedAtISO).toBe('2026-02-02T00:00:00.000Z');
    expect(next.tagline).toBe('Original tagline');
    expect(next.weightage).toBe('High yield');
    expect(next.sourceTag).toBe('SMFM Consult #69');
    expect(module.title).toBe('Original title');
  });

  it('returns the curated module when there is no entry', () => {
    expect(applyIndexEntry(module, undefined)).toBe(module);
  });
});

describe('applyModuleOverride', () => {
  it('returns the curated module when the override is null or empty', () => {
    expect(applyModuleOverride(module, null)).toBe(module);
    expect(applyModuleOverride(module, undefined)).toBe(module);
    expect(applyModuleOverride(module, {})).toBe(module);
  });

  it('merges a note override into its own section only', () => {
    const next = applyModuleOverride(module, {
      notes: { s1: { heading: 'New heading', intro: 'New intro', bullets: ['only'] } },
    });

    expect(next.notes[0].heading).toBe('New heading');
    expect(next.notes[0].intro).toBe('New intro');
    expect(next.notes[0].bullets).toEqual(['only']);
    expect(next.notes[0].table).toEqual(module.notes[0].table);
    expect(next.notes[0].code).toEqual(module.notes[0].code);
    expect(next.notes[0].diagram).toBe(module.notes[0].diagram);
    expect(next.notes[1]).toBe(module.notes[1]);
  });

  it('ignores overrides for sections that no longer exist', () => {
    const next = applyModuleOverride(module, { notes: { 'does-not-exist': { heading: 'Ghost' } } });

    expect(next).toBe(module);
    expect(next.notes[0].heading).toBe('Section one');
  });

  it('replaces a table but keeps the diagram and the code language', () => {
    const next = applyModuleOverride(module, {
      notes: { s1: { table: { head: ['Only'], rows: [['value']] } } },
    });

    expect(next.notes[0].table).toEqual({ head: ['Only'], rows: [['value']] });
    expect(next.notes[0].code?.language).toBe('mermaid');
    expect(next.notes[0].diagram).toBe(module.notes[0].diagram);
  });

  it('updates flashcards and MCQs by id without reordering them', () => {
    const next = applyModuleOverride(module, {
      flashcards: { c2: { front: 'New front 2', back: 'New back 2' } },
      mcqs: {
        q1: { stem: 'New stem', options: ['W', 'X', 'Y', 'Z'], answerIndex: 3, explanation: 'New why.' },
      },
    });

    expect(next.flashcards.map((card) => card.id)).toEqual(['c1', 'c2']);
    expect(next.flashcards[0]).toBe(module.flashcards[0]);
    expect(next.flashcards[1]).toEqual({ id: 'c2', front: 'New front 2', back: 'New back 2' });
    expect(next.mcqs[0]).toEqual({
      id: 'q1',
      stem: 'New stem',
      options: ['W', 'X', 'Y', 'Z'],
      answerIndex: 3,
      explanation: 'New why.',
    });
  });

  it('replaces module-level fields', () => {
    const next = applyModuleOverride(module, {
      title: 'New title',
      shortTitle: 'New short',
      summary: 'New summary',
      tagline: 'New tagline',
      weightage: 'Very high yield',
      sourceTag: 'Updated source',
    });

    expect(next).toMatchObject({
      title: 'New title',
      shortTitle: 'New short',
      summary: 'New summary',
      tagline: 'New tagline',
      weightage: 'Very high yield',
      sourceTag: 'Updated source',
    });
    expect(next.id).toBe('m1');
    expect(next.track).toBe('NEET_PG');
  });
});
