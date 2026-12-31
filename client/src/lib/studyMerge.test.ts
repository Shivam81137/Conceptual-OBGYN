import { describe, expect, it } from 'vitest';
import type { StudyStatePayload } from '@/types/history';
import { decideLocalDataAction, mergeStudyStates, studyStateAddsData } from './studyMerge';

const empty: StudyStatePayload = {
  cardRatings: {},
  mcqAnswers: {},
  mcqCorrect: {},
  openedModules: {},
  lastModuleByTrack: {},
  savedPearls: [],
};

const guest: StudyStatePayload = {
  ...empty,
  cardRatings: { 'card-1': { rating: 'good', reviewedAtISO: '2026-12-30T10:00:00.000Z' } },
  mcqAnswers: { 'mod-1:q1': 2, 'mod-1:q2': 0, 'mod-2:q1': 1 },
  mcqCorrect: { 'mod-1:q1': true, 'mod-1:q2': false, 'mod-2:q1': true },
  openedModules: { 'mod-1': '2026-12-30T09:00:00.000Z' },
  savedPearls: [
    {
      id: 'pearl-guest',
      text: 'Guest pearl',
      query: 'q',
      track: 'NEET_PG',
      sourceTag: null,
      savedAtISO: '2026-12-30T10:05:00.000Z',
    },
  ],
};

const account: StudyStatePayload = {
  ...empty,
  cardRatings: { 'card-2': { rating: 'easy', reviewedAtISO: '2026-12-29T10:00:00.000Z' } },
  mcqAnswers: { 'mod-3:q1': 3 },
  openedModules: { 'mod-3': '2026-12-29T09:00:00.000Z' },
};

describe('guest → account merge', () => {
  it('preserves every guest MCQ answer and card rating (union, never overwrite)', () => {
    const merged = mergeStudyStates(guest, account);
    expect(Object.keys(merged.mcqAnswers)).toHaveLength(4);
    expect(merged.mcqAnswers['mod-1:q1']).toBe(2);
    expect(merged.mcqAnswers['mod-3:q1']).toBe(3);
    expect(Object.values(merged.mcqCorrect).filter(Boolean)).toHaveLength(2);
    expect(Object.keys(merged.cardRatings)).toHaveLength(2);
    expect(Object.keys(merged.openedModules)).toHaveLength(2);
    expect(merged.savedPearls.map((pearl) => pearl.id)).toContain('pearl-guest');
  });

  it('merging into an empty account keeps the guest MCQ count intact', () => {
    const merged = mergeStudyStates(guest, empty);
    expect(Object.keys(merged.mcqAnswers)).toHaveLength(Object.keys(guest.mcqAnswers).length);
  });

  it('account answer wins a locked-MCQ conflict; newer card review wins', () => {
    const local: StudyStatePayload = {
      ...empty,
      mcqAnswers: { 'mod-1:q1': 1 },
      cardRatings: { 'card-1': { rating: 'again', reviewedAtISO: '2026-12-31T10:00:00.000Z' } },
    };
    const remote: StudyStatePayload = {
      ...empty,
      mcqAnswers: { 'mod-1:q1': 2 },
      cardRatings: { 'card-1': { rating: 'good', reviewedAtISO: '2026-12-30T10:00:00.000Z' } },
    };
    const merged = mergeStudyStates(local, remote);
    expect(merged.mcqAnswers['mod-1:q1']).toBe(2);
    expect(merged.cardRatings['card-1'].rating).toBe('again');
  });

  it('detects when in-flight local work adds data beyond the server state', () => {
    expect(studyStateAddsData(guest, account)).toBe(true);
    expect(studyStateAddsData(empty, account)).toBe(false);
    expect(studyStateAddsData(account, account)).toBe(false);
  });
});

describe('per-user isolation on a shared browser', () => {
  it('guest work merges into the first account only', () => {
    expect(decideLocalDataAction('guest', 'user-a')).toBe('merge-guest');
    expect(decideLocalDataAction(null, 'user-a')).toBe('merge-guest');
    /* After that merge the owner marker is user-a, so user-b never inherits it. */
    expect(decideLocalDataAction('user-a', 'user-b')).toBe('clear-other');
  });

  it("the same user's local copy merges back (offline edits survive)", () => {
    expect(decideLocalDataAction('user-a', 'user-a')).toBe('merge-own');
  });
});
