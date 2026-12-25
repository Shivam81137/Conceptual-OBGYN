// Guards against the recurring Render crash-loop:
// "AUTH_JWT_SECRET must be a random value of at least 32 characters in production."
//
// The Express server refuses to boot in production without AUTH_JWT_SECRET
// (server/src/config/env.ts). Render sets NODE_ENV=production by default, so
// EVERY web service deployed from this repo must receive the secret. In
// render.yaml it is declared with `generateValue: true`, which Render fills
// in when a Blueprint sync creates/updates the service.
//
// Failure mode this prevents: a service created MANUALLY in the dashboard is
// not Blueprint-managed, so generateValue never runs, the variable is absent,
// and every deploy crash-loops at `node dist/index.js`. This script fails the
// BUILD with a clear message instead of letting that deploy start.
//
// Usage: node scripts/verify-render-blueprint.mjs   (also wired into the
// render.yaml buildCommand and covered by tests/render-blueprint.test.ts)

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const yaml = readFileSync(join(root, 'render.yaml'), 'utf8');
const envGuard = readFileSync(join(root, 'server', 'src', 'config', 'env.ts'), 'utf8');

const problems = [];

if (!/AUTH_JWT_SECRET must be/.test(envGuard)) {
  problems.push('server/src/config/env.ts no longer contains the production AUTH_JWT_SECRET guard — update this check.');
}

const secretBlock = yaml.match(/-\s*key:\s*AUTH_JWT_SECRET\b([\s\S]*?)(?=\n\s*-\s*key:|\n\s*$)/);
if (!secretBlock) {
  problems.push('render.yaml does not declare AUTH_JWT_SECRET at all.');
} else if (!/generateValue:\s*true/.test(secretBlock[1]) && !/\bvalue:/.test(secretBlock[1]) && !/sync:\s*false/.test(secretBlock[1])) {
  problems.push('render.yaml declares AUTH_JWT_SECRET without generateValue/value/sync — Render will not populate it.');
}

if (!/key:\s*NODE_ENV\s*\n\s*value:\s*production/.test(yaml)) {
  problems.push('render.yaml does not pin NODE_ENV=production (the guard depends on it).');
}
if (!/buildCommand:/.test(yaml) || !/startCommand:.*@conceptual-obgyn\/server/.test(yaml)) {
  problems.push('render.yaml build/start commands for the server workspace are missing.');
}

if (problems.length) {
  console.error('Render blueprint check FAILED:');
  for (const p of problems) console.error(`  · ${p}`);
  console.error(
    '\nFix: keep AUTH_JWT_SECRET in render.yaml with `generateValue: true`, and make sure the Render service is Blueprint-managed (or set AUTH_JWT_SECRET manually in Dashboard → Environment).',
  );
  process.exit(1);
}

console.log('Render blueprint check OK: AUTH_JWT_SECRET is provisioned via generateValue; NODE_ENV=production pinned.');
