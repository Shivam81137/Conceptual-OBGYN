import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

/**
 * Bundles the `/api/content` handler into a standalone CommonJS function.
 *
 * Vercel's Node builder did not compile the handler's relative TypeScript
 * imports into the function output, so the deployed function crashed before
 * running. Shipping a self-contained bundle removes that build-time
 * dependency; `@vercel/blob` stays external and comes from node_modules.
 */

const root = fileURLToPath(new URL('..', import.meta.url));

await build({
  absWorkingDir: root,
  entryPoints: ['content-api/content.ts'],
  outfile: 'api/content.js',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['@vercel/blob'],
  legalComments: 'none',
  logLevel: 'info',
});
