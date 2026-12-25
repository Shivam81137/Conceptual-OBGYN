import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./client/src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['client/src/**/*.test.ts', 'client/dev/**/*.test.ts', 'tests/api/**/*.test.ts', 'tests/*.test.ts'],
  },
});
