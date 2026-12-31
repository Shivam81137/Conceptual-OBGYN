import { describe, expect, it } from 'vitest';
import { fetchFinalModule } from './finalModule';

describe('fetchFinalModule', () => {
  it('loads the finalized notes for all 41 modules directly from the app bundle', async () => {
    for (let num = 1; num <= 41; num += 1) {
      const mod = await fetchFinalModule(num);
      expect(mod, `module ${num}`).not.toBeNull();
      expect(mod?.sections).toHaveLength(11);
    }
  });

  it('returns null for a module number that does not exist', async () => {
    await expect(fetchFinalModule(42)).resolves.toBeNull();
  });
});
