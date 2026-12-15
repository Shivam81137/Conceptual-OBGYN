import { beforeEach, describe, expect, it } from 'vitest';
import { selectIsDirty, useContentEditStore } from './useContentEditStore';

const state = () => useContentEditStore.getState();

beforeEach(() => {
  state().end();
});

describe('content edit store', () => {
  it('begins clean with an empty draft', () => {
    state().begin('m1', 0, null);

    expect(state().moduleId).toBe('m1');
    expect(state().baseVersion).toBe(0);
    expect(state().draft).toEqual({});
    expect(selectIsDirty(state())).toBe(false);
  });

  it('keeps a restored draft dirty when there is no saved override', () => {
    state().begin('m1', 0, { title: 'Draft title' }, null);

    expect(state().baseline).toEqual({});
    expect(selectIsDirty(state())).toBe(true);
  });

  it('sets a nested value immutably and becomes dirty', () => {
    state().begin('m1', 0, null);
    const before = state().draft;

    state().setAt(['notes', 's1', 'heading'], 'New heading');

    expect(state().draft).toEqual({ notes: { s1: { heading: 'New heading' } } });
    expect(state().draft).not.toBe(before);
    expect(selectIsDirty(state())).toBe(true);
  });

  it('creates a sparse array of the right length for an index path', () => {
    state().begin('m1', 0, null);

    state().setAt(['notes', 's1', 'bullets', 1], 'Second');

    const bullets = state().draft.notes?.s1?.bullets;
    expect(bullets).toHaveLength(2);
    expect(bullets?.[1]).toBe('Second');
    expect(bullets?.[0]).toBeUndefined();
  });

  it('resets back to the baseline and clears the dirty flag', () => {
    state().begin('m1', 0, { tagline: 'Saved tagline' });
    state().setAt(['tagline'], 'Changed');

    state().resetDraft();

    expect(state().draft).toEqual({ tagline: 'Saved tagline' });
    expect(selectIsDirty(state())).toBe(false);
  });

  it('discards edits back to the baseline', () => {
    state().begin('m1', 0, { tagline: 'Saved tagline' });
    state().setAt(['title'], 'New title');

    state().discard();

    expect(state().draft).toEqual({ tagline: 'Saved tagline' });
    expect(selectIsDirty(state())).toBe(false);
    expect(state().status).toBe('idle');
  });

  it('records a save as the new baseline and version', () => {
    state().begin('m1', 0, null);
    state().setAt(['title'], 'Saved title');

    state().setSaved(state().draft, 3);

    expect(state().baseVersion).toBe(3);
    expect(state().baseline).toEqual({ title: 'Saved title' });
    expect(state().draft).toEqual({ title: 'Saved title' });
    expect(selectIsDirty(state())).toBe(false);
    expect(state().status).toBe('saved');
  });

  it('keeps edits typed while a save is in flight and stays dirty', () => {
    state().begin('m1', 0, null);
    state().setAt(['title'], 'Saved title');
    const sent = state().draft;

    state().setAt(['title'], 'Typed during the save');
    state().setSaved(sent, 3);

    expect(state().baseVersion).toBe(3);
    expect(state().baseline).toEqual({ title: 'Saved title' });
    expect(state().draft).toEqual({ title: 'Typed during the save' });
    expect(selectIsDirty(state())).toBe(true);
    expect(state().status).toBe('idle');
  });

  it('marks a version conflict and clears it when editing resumes', () => {
    state().begin('m1', 1, null);

    state().setError('This module changed on another device.', true);
    expect(state().conflict).toBe(true);

    state().setAt(['title'], 'Changed after the conflict');
    expect(state().conflict).toBe(false);
  });

  it('clears everything on end', () => {
    state().begin('m1', 2, { title: 'X' });
    state().setError('boom');

    state().end();

    expect(state().moduleId).toBeNull();
    expect(state().baseVersion).toBe(0);
    expect(state().draft).toEqual({});
    expect(state().baseline).toEqual({});
    expect(state().status).toBe('idle');
    expect(state().error).toBeNull();
  });
});
