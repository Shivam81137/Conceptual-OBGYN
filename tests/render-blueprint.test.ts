import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regression guard for the recurring Render crash-loop:
 * server/src/config/env.ts throws at boot when NODE_ENV=production and
 * AUTH_JWT_SECRET is unset/short. Render defaults NODE_ENV=production, so
 * render.yaml must provision the secret (generateValue) for every service
 * created from the Blueprint. See scripts/verify-render-blueprint.mjs.
 */
describe('Render blueprint provisioning', () => {
  const root = process.cwd();
  const yaml = readFileSync(join(root, 'render.yaml'), 'utf8');
  const envTs = readFileSync(join(root, 'server', 'src', 'config', 'env.ts'), 'utf8');

  it('server still guards production AUTH_JWT_SECRET', () => {
    expect(envTs).toContain('AUTH_JWT_SECRET must be');
    expect(envTs).toContain('at least 32 characters in production');
  });

  it('render.yaml provisions AUTH_JWT_SECRET via generateValue', () => {
    const block = yaml.match(/-\s*key:\s*AUTH_JWT_SECRET\b([\s\S]*?)(?=\n\s*-\s*key:|\n\s*$)/);
    expect(block, 'AUTH_JWT_SECRET env var declared in render.yaml').not.toBeNull();
    expect(block![1]).toMatch(/generateValue:\s*true/);
  });

  it('render.yaml pins NODE_ENV=production and server workspace commands', () => {
    expect(yaml).toMatch(/key:\s*NODE_ENV\s*\n\s*value:\s*production/);
    expect(yaml).toMatch(/buildCommand:/);
    expect(yaml).toMatch(/startCommand:.*@conceptual-obgyn\/server/);
  });

  it('render.yaml declares the auth dashboard vars as sync: false', () => {
    for (const key of [
      'APP_URL',
      'RESEND_API_KEY',
      'AUTH_EMAIL_FROM',
      'GOOGLE_CLIENT_ID',
      'GOOGLE_CLIENT_SECRET',
      'GOOGLE_REDIRECT_URI',
    ]) {
      const block = yaml.match(new RegExp(`-\\s*key:\\s*${key}\\b([\\s\\S]*?)(?=\\n\\s*-\\s*key:|\\n\\s*$)`));
      expect(block, `${key} env var declared in render.yaml`).not.toBeNull();
      expect(block![1]).toMatch(/sync:\s*false/);
    }
  });

  it('render.yaml build runs the blueprint verification first', () => {
    expect(yaml).toContain('node scripts/verify-render-blueprint.mjs');
  });
});
