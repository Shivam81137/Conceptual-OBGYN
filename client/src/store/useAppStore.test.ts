import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { McqContext } from '@/lib/mcqContext';
import type { useAppStore as UseAppStore } from './useAppStore';

let useAppStore: typeof UseAppStore;

beforeAll(async () => {
  /* The store persists the theme to localStorage; stub it for node. */
  const backing = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => backing.set(key, value),
    removeItem: (key: string) => backing.delete(key),
  });
  ({ useAppStore } = await import('./useAppStore'));
});

beforeEach(() => {
  useAppStore.setState({ aiPrefill: null, spotlightTrack: null, spotlightNonce: 0 });
});

const mcqContext: McqContext = {
  question: 'Stem?',
  options: ['A', 'B', 'C', 'D'],
  chosenIndex: 0,
  correctIndex: 1,
  moduleId: 'm1',
  moduleTitle: 'Module One',
  explanation: 'Because B.',
};

describe('aiPrefill hand-off', () => {
  it('carries mcqContext through prefillAiStudio', () => {
    useAppStore.getState().prefillAiStudio('Why is “B” correct?\n\nStem?', 'NEET_PG', mcqContext);
    const prefill = useAppStore.getState().aiPrefill;
    expect(prefill?.query).toContain('Why is “B” correct?');
    expect(prefill?.track).toBe('NEET_PG');
    expect(prefill?.mcqContext).toEqual(mcqContext);
  });

  it('plain prefill without context stays backward compatible', () => {
    useAppStore.getState().prefillAiStudio('Explain PPH', 'NEET_UG');
    const prefill = useAppStore.getState().aiPrefill;
    expect(prefill?.query).toBe('Explain PPH');
    expect(prefill?.mcqContext).toBeNull();
  });

  it('consumeAiPrefill clears query and context together', () => {
    useAppStore.getState().prefillAiStudio('Why?', 'NEET_PG', mcqContext);
    useAppStore.getState().consumeAiPrefill();
    expect(useAppStore.getState().aiPrefill).toBeNull();
  });
});
