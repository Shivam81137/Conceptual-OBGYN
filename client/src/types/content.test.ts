import { describe, expect, it } from 'vitest';
import {
  moduleOverrideDraftSchema,
  moduleOverrideSchema,
  saveOverrideRequestSchema,
  trackContentDocSchema,
} from './content';

const valid = {
  title: 'Hepatitis B in Pregnancy',
  notes: { 'hbv-framework': { heading: 'Why prevention matters', bullets: ['One', 'Two'] } },
  flashcards: { 'hbv-1': { front: 'Threshold?', back: '200,000 IU/mL' } },
  mcqs: { 'hbv-q1': { stem: 'Best next step?', options: ['A', 'B', 'C', 'D'], answerIndex: 1 } },
};

const withNote = (note: Record<string, unknown>) => ({ ...valid, notes: { s1: note } });
const withMcq = (mcq: Record<string, unknown>) => ({ ...valid, mcqs: { q1: mcq } });

describe('moduleOverrideSchema', () => {
  it('accepts a full override', () => {
    expect(moduleOverrideSchema.safeParse(valid).success).toBe(true);
  });

  it('rejects a heading over 200 characters', () => {
    expect(moduleOverrideSchema.safeParse(withNote({ heading: 'x'.repeat(201) })).success).toBe(false);
    expect(moduleOverrideSchema.safeParse(withNote({ heading: 'x'.repeat(200) })).success).toBe(true);
  });

  it('only allows answer indexes 0 to 3', () => {
    const base = { stem: 'Best next step?', options: ['A', 'B', 'C', 'D'] };
    expect(moduleOverrideSchema.safeParse(withMcq({ ...base, answerIndex: 4 })).success).toBe(false);
    expect(moduleOverrideSchema.safeParse(withMcq({ ...base, answerIndex: 3 })).success).toBe(true);
  });

  it('rejects unknown keys at every level', () => {
    expect(moduleOverrideSchema.safeParse({ ...valid, extra: true }).success).toBe(false);
    expect(moduleOverrideSchema.safeParse(withNote({ heading: 'Fine', extra: true })).success).toBe(false);
  });
});

describe('moduleOverrideDraftSchema', () => {
  it('accepts a temporarily empty required field while the strict schema rejects it', () => {
    const draft = withNote({ heading: '', bullets: ['One', ''] });
    expect(moduleOverrideDraftSchema.safeParse(draft).success).toBe(true);
    expect(moduleOverrideSchema.safeParse(draft).success).toBe(false);
  });

  it('still enforces caps and unknown keys', () => {
    expect(moduleOverrideDraftSchema.safeParse(withNote({ heading: 'x'.repeat(201) })).success).toBe(false);
    expect(moduleOverrideDraftSchema.safeParse(withNote({ heading: '', extra: true })).success).toBe(false);
  });
});

describe('saveOverrideRequestSchema', () => {
  it('accepts a valid save request', () => {
    const request = { track: 'NEET_PG', moduleId: 'pg-mod-1', baseVersion: 0, override: valid };
    expect(saveOverrideRequestSchema.safeParse(request).success).toBe(true);
  });

  it('rejects an unknown track and a negative base version', () => {
    const request = { track: 'NEET_PG', moduleId: 'pg-mod-1', baseVersion: 0, override: valid };
    expect(saveOverrideRequestSchema.safeParse({ ...request, track: 'NEET_UG2' }).success).toBe(false);
    expect(saveOverrideRequestSchema.safeParse({ ...request, baseVersion: -1 }).success).toBe(false);
  });
});

describe('trackContentDocSchema', () => {
  it('requires a non-negative integer version and an ISO timestamp', () => {
    const doc = { version: 1, updatedAtISO: '2026-12-14T10:00:00.000Z', modules: {} };
    expect(trackContentDocSchema.safeParse(doc).success).toBe(true);
    expect(trackContentDocSchema.safeParse({ ...doc, updatedAtISO: 'nope' }).success).toBe(false);
    expect(trackContentDocSchema.safeParse({ ...doc, version: -1 }).success).toBe(false);
  });
});
