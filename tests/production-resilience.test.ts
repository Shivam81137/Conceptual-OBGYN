import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/*
 * Regression suite for the 2026-12-31 login outage: production boot guards
 * crash-looped the API when optional/deployment env vars were missing, so an
 * old deploy kept serving (no /auth/config, no credentialed CORS) and the
 * client reported "Could not reach the server."
 *
 * Contract now: only a weak AUTH_JWT_SECRET refuses boot. Everything else
 * boots degraded — /health + /auth/config report issue codes, auth/history
 * answer 503 AUTH_NOT_CONFIGURED, Google/email disable themselves.
 */
const testDir = vi.hoisted(() => {
  const dir = `/tmp/conceptual-obgyn-resilience-test-${process.pid}-${Math.floor(Math.random() * 1e9)}`;
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'silent';
  process.env.AUTH_JWT_SECRET = 'test-secret-that-is-long-enough-for-signing-123456';
  process.env.APP_URL = 'http://localhost:5173';
  process.env.CORS_ORIGINS = 'http://localhost:5173';
  process.env.AUTH_FILE_STORE_PATH = `${dir}/users.json`;
  process.env.AUTH_SESSION_FILE_STORE_PATH = `${dir}/sessions.json`;
  process.env.AUTH_ACTION_TOKEN_FILE_STORE_PATH = `${dir}/auth-tokens.json`;
  process.env.HISTORY_FILE_STORE_PATH = `${dir}/history.json`;
  delete process.env.MONGODB_URI;
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GOOGLE_REDIRECT_URI;
  delete process.env.RESEND_API_KEY;
  delete process.env.AUTH_EMAIL_FROM;
  return dir;
});
void testDir;

import type { AddressInfo, Server } from 'node:net';
import { createApp } from '../server/src/app';
import {
  assessProductionEnv,
  env,
  type ProductionEnvInput,
} from '../server/src/config/env';
import { getUsersRepository } from '../server/src/modules/auth/auth.repository';
import { signupBodySchema, updateProfileBodySchema } from '../server/src/modules/auth/auth.schema';
import { getHistoryRepository } from '../server/src/modules/history/history.repository';
import { emptyStudyState, type StudyState } from '../server/src/modules/history/history.schema';
import { historyService, mergeStates } from '../server/src/modules/history/history.service';
import { HttpError } from '../server/src/utils/httpError';

const GOOD_PROD: ProductionEnvInput = {
  NODE_ENV: 'production',
  AUTH_JWT_SECRET: 'a-random-production-secret-with-48-characters!!',
  MONGODB_URI: 'mongodb+srv://cluster.example.net/obgyn',
  CORS_ORIGINS: 'https://conceptual-obgyn.vercel.app',
  APP_URL: 'https://conceptual-obgyn.vercel.app',
  AUTH_COOKIE_SAME_SITE: 'auto',
  AUTH_COOKIE_SECURE: 'auto',
};

describe('production config assessment', () => {
  it('accepts a correct production config', () => {
    expect(assessProductionEnv(GOOD_PROD)).toEqual([]);
  });

  it('only a weak/default JWT secret is fatal', () => {
    for (const secret of ['short', 'dev-only-secret-change-me-before-deploying', '']) {
      const issues = assessProductionEnv({ ...GOOD_PROD, AUTH_JWT_SECRET: secret });
      expect(issues).toContainEqual(
        expect.objectContaining({ code: 'AUTH_JWT_SECRET_WEAK', fatal: true }),
      );
    }
  });

  it('missing/invalid deployment config degrades instead of crashing', () => {
    const issues = assessProductionEnv({
      ...GOOD_PROD,
      MONGODB_URI: undefined,
      CORS_ORIGINS: '*',
      APP_URL: 'http://localhost:5173',
      RESEND_API_KEY: 're_only_half',
      GOOGLE_CLIENT_ID: 'only-one-of-three',
      AUTH_COOKIE_SAME_SITE: 'none',
      AUTH_COOKIE_SECURE: 'false',
    });
    const codes = issues.map((issue) => issue.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'MONGODB_URI_MISSING',
        'CORS_ORIGINS_WILDCARD',
        'CORS_ORIGINS_MISSING_EXACT_ORIGIN',
        'APP_URL_NOT_HTTPS',
        'RESEND_INCOMPLETE',
        'GOOGLE_INCOMPLETE',
        'AUTH_COOKIE_SAMESITE_SECURE_MISMATCH',
      ]),
    );
    expect(issues.every((issue) => !issue.fatal)).toBe(true);
  });

  it('flags a malformed Mongo URI and invalid CORS entries as non-fatal', () => {
    const codes = assessProductionEnv({
      ...GOOD_PROD,
      MONGODB_URI: 'postgres://nope',
      CORS_ORIGINS: 'https://app.example.com/some/path,not-a-url',
    }).map((issue) => issue.code);
    expect(codes).toContain('MONGODB_URI_INVALID');
    expect(codes).toContain('CORS_ORIGINS_INVALID');
  });

  it('an https APP_URL satisfies the exact-origin requirement', () => {
    const codes = assessProductionEnv({ ...GOOD_PROD, CORS_ORIGINS: '*' }).map((issue) => issue.code);
    expect(codes).toContain('CORS_ORIGINS_WILDCARD');
    expect(codes).not.toContain('CORS_ORIGINS_MISSING_EXACT_ORIGIN');
  });

  it('auth and history stores answer 503 AUTH_NOT_CONFIGURED in production without Mongo', () => {
    const mutableEnv = env as unknown as { isProduction: boolean };
    mutableEnv.isProduction = true;
    try {
      for (const getRepository of [getUsersRepository, getHistoryRepository]) {
        try {
          getRepository();
          throw new Error('expected repository guard to throw');
        } catch (error) {
          expect(error).toBeInstanceOf(HttpError);
          expect(error).toMatchObject({ status: 503, code: 'AUTH_NOT_CONFIGURED' });
        }
      }
    } finally {
      mutableEnv.isProduction = false;
    }
  });
});

/* ------------------------------------------------------- subprocess boot --- */

const STRONG_SECRET = 'subprocess-production-secret-with-48-characters!!';

const bootServer = async (
  extraEnv: Record<string, string>,
): Promise<{ child: ChildProcess; baseUrl: string; output: () => string }> => {
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  let output = '';
  const child = spawn(join(process.cwd(), 'node_modules', '.bin', 'tsx'), ['server/src/index.ts'], {
    cwd: process.cwd(),
    env: {
      PATH: process.env.PATH ?? '',
      HOME: process.env.HOME ?? '',
      NODE_ENV: 'production',
      PORT: String(port),
      AUTH_JWT_SECRET: STRONG_SECRET,
      ...extraEnv,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString()));
  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 30_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`server exited early (${child.exitCode}):\n${output}`);
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) break;
    } catch {
      /* not listening yet */
    }
    if (Date.now() > deadline) throw new Error(`server did not boot in time:\n${output}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return { child, baseUrl, output: () => output };
};

describe('production boot resilience (subprocess)', () => {
  it(
    'boots with missing/invalid optional env: health up, auth 503 AUTH_NOT_CONFIGURED',
    async () => {
      const { child, baseUrl, output } = await bootServer({
        APP_URL: 'not a url',
        CORS_ORIGINS: '*',
        GOOGLE_CLIENT_ID: 'only-one-of-three',
        GOOGLE_REDIRECT_URI: '::not-a-url',
        RESEND_API_KEY: 're_only_half',
        AUTH_COOKIE_SAME_SITE: 'none',
        AUTH_COOKIE_SECURE: 'false',
        AUTH_ACCESS_TOKEN_TTL_MINUTES: 'banana',
        AUTH_COOKIE_NAME: 'bad name!',
        LOG_LEVEL: 'loud',
        // MONGODB_URI deliberately absent.
      });
      try {
        const health = await fetch(`${baseUrl}/health`);
        expect(health.status).toBe(200);
        const healthBody = (await health.json()) as {
          database: { ready: boolean };
          auth: { configured: boolean; ready: boolean; issues: string[]; googleEnabled: boolean };
        };
        expect(healthBody.database.ready).toBe(false);
        expect(healthBody.auth.configured).toBe(false);
        expect(healthBody.auth.ready).toBe(false);
        expect(healthBody.auth.googleEnabled).toBe(false);
        expect(healthBody.auth.issues).toEqual(
          expect.arrayContaining([
            'MONGODB_URI_MISSING',
            'CORS_ORIGINS_WILDCARD',
            'APP_URL_INVALID',
            'GOOGLE_INCOMPLETE',
            'RESEND_INCOMPLETE',
            'AUTH_COOKIE_SAMESITE_SECURE_MISMATCH',
          ]),
        );
        /* Loud in the log, with codes an operator can act on. */
        expect(output()).toContain('MONGODB_URI_MISSING');

        const config = await fetch(`${baseUrl}/api/v1/auth/config`);
        expect(config.status).toBe(200);
        await expect(config.json()).resolves.toMatchObject({
          success: true,
          data: { googleEnabled: false, authConfigured: false, authReady: false },
        });

        const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'student@example.com', password: 'Study1234' }),
        });
        expect(login.status).toBe(503);
        await expect(login.json()).resolves.toMatchObject({
          success: false,
          error: { code: 'AUTH_NOT_CONFIGURED' },
        });

        /* Content still serves while auth is degraded. */
        const tracks = await fetch(`${baseUrl}/api/v1/tracks/summary`);
        expect(tracks.status).toBe(200);
      } finally {
        child.kill('SIGTERM');
      }
    },
    60_000,
  );

  it(
    'credentialed CORS reflects the https APP_URL origin even when CORS_ORIGINS is a wildcard',
    async () => {
      const { child, baseUrl } = await bootServer({
        APP_URL: 'https://client.example.com',
        CORS_ORIGINS: '*',
      });
      try {
        const preflight = await fetch(`${baseUrl}/api/v1/auth/login`, {
          method: 'OPTIONS',
          headers: {
            Origin: 'https://client.example.com',
            'Access-Control-Request-Method': 'POST',
            'Access-Control-Request-Headers': 'content-type',
          },
        });
        expect(preflight.headers.get('access-control-allow-origin')).toBe('https://client.example.com');
        expect(preflight.headers.get('access-control-allow-credentials')).toBe('true');

        /* A wildcard is never reflected with credentials for other origins. */
        const denied = await fetch(`${baseUrl}/api/v1/auth/config`, {
          headers: { Origin: 'https://evil.example.com' },
        });
        expect(denied.status).toBe(403);
        expect(denied.headers.get('access-control-allow-origin')).not.toBe('https://evil.example.com');
        expect(denied.headers.get('access-control-allow-origin')).not.toBe('*');
      } finally {
        child.kill('SIGTERM');
      }
    },
    60_000,
  );

  it('refuses to boot with a weak production JWT secret', () => {
    const result = spawnSync(join(process.cwd(), 'node_modules', '.bin', 'tsx'), ['server/src/index.ts'], {
      cwd: process.cwd(),
      env: {
        PATH: process.env.PATH ?? '',
        HOME: process.env.HOME ?? '',
        NODE_ENV: 'production',
        PORT: '29999',
        AUTH_JWT_SECRET: 'too-short',
      },
      encoding: 'utf8',
      timeout: 30_000,
    });
    expect(result.status).toBe(1);
    expect(`${result.stdout}\n${result.stderr}`).toContain(
      'AUTH_JWT_SECRET must be a random value of at least 32 characters in production',
    );
  }, 60_000);
});

/* ------------------------------------------------------------ PATCH /me --- */

describe('profile update (PATCH /auth/me)', () => {
  let server: Server;
  let baseUrl: string;
  const PASSWORD = 'Study1234';

  beforeAll(async () => {
    server = createApp().listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('signup requires a non-empty display name', () => {
    const base = { email: 'name@example.com', password: PASSWORD, trackFocus: 'NEET_PG' };
    expect(signupBodySchema.safeParse(base).success).toBe(false);
    expect(signupBodySchema.safeParse({ ...base, displayName: '   ' }).success).toBe(false);
    expect(signupBodySchema.safeParse({ ...base, displayName: ' A ' }).success).toBe(false);
    expect(signupBodySchema.safeParse({ ...base, displayName: '  Asha Rao  ' }).success).toBe(true);
  });

  it('update schema trims, requires a field, and strips role/email', () => {
    expect(updateProfileBodySchema.safeParse({}).success).toBe(false);
    expect(updateProfileBodySchema.safeParse({ displayName: '   ' }).success).toBe(false);
    expect(updateProfileBodySchema.safeParse({ role: 'admin' }).success).toBe(false);
    const parsed = updateProfileBodySchema.parse({
      displayName: '  Asha Rao  ',
      trackFocus: 'NEET_UG',
      role: 'admin',
      email: 'attacker@example.com',
    });
    expect(parsed).toEqual({ displayName: 'Asha Rao', trackFocus: 'NEET_UG' });
  });

  it('persists displayName + trackFocus and returns { user }', async () => {
    const email = `profile-${Date.now()}@example.com`;
    const signup = await fetch(`${baseUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Old Name', email, password: PASSWORD, trackFocus: 'NEET_PG' }),
    });
    expect(signup.status).toBe(201);
    const { data } = (await signup.json()) as { data: { token: string } };
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${data.token}` };

    const patch = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: 'PATCH',
      headers: auth,
      body: JSON.stringify({ displayName: '  New Name  ', trackFocus: 'NEET_UG', role: 'admin' }),
    });
    expect(patch.status).toBe(200);
    await expect(patch.json()).resolves.toMatchObject({
      success: true,
      data: { user: { email, displayName: 'New Name', trackFocus: 'NEET_UG', role: 'student' } },
    });

    /* Partial update: name only, track untouched. */
    const patchNameOnly = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: 'PATCH',
      headers: auth,
      body: JSON.stringify({ displayName: 'Final Name' }),
    });
    expect(patchNameOnly.status).toBe(200);
    await expect(patchNameOnly.json()).resolves.toMatchObject({
      data: { user: { displayName: 'Final Name', trackFocus: 'NEET_UG' } },
    });

    const me = await fetch(`${baseUrl}/api/v1/auth/me`, { headers: auth });
    await expect(me.json()).resolves.toMatchObject({
      data: { user: { displayName: 'Final Name', trackFocus: 'NEET_UG' } },
    });

    /* Persisted, not just echoed: a fresh login sees the new profile. */
    const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD }),
    });
    expect(login.status).toBe(200);
    await expect(login.json()).resolves.toMatchObject({
      data: { user: { displayName: 'Final Name', trackFocus: 'NEET_UG' } },
    });

    /* Validation + auth failures. */
    const emptyName = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: 'PATCH',
      headers: auth,
      body: JSON.stringify({ displayName: '   ' }),
    });
    expect(emptyName.status).toBe(422);
    const emptyBody = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: 'PATCH',
      headers: auth,
      body: JSON.stringify({}),
    });
    expect(emptyBody.status).toBe(422);
    const anonymous = await fetch(`${baseUrl}/api/v1/auth/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Nope Name' }),
    });
    expect(anonymous.status).toBe(401);
  });
});

/* --------------------------------------------------------------- history --- */

const stateWith = (patch: Partial<StudyState>): StudyState => ({ ...emptyStudyState(), ...patch });
const NOW = new Date().toISOString();

describe('history persistence', () => {
  it('mergeStates unions counts and keeps the account MCQ verdict', () => {
    const server = stateWith({
      mcqAnswers: { 'm1:q1': 0 },
      mcqCorrect: { 'm1:q1': true },
      openedModules: { m1: NOW },
    });
    const guest = stateWith({
      mcqAnswers: { 'm1:q1': 3, 'm1:q2': 1 },
      mcqCorrect: { 'm1:q1': false, 'm1:q2': false, 'm9:orphan': true },
      cardRatings: { 'm1-c1': { rating: 'good', reviewedAtISO: NOW } },
      openedModules: { m2: NOW },
    });
    const merged = mergeStates(server, guest);
    expect(merged.mcqAnswers).toEqual({ 'm1:q1': 0, 'm1:q2': 1 });
    /* Orphan correctness (no answer) is pruned; account verdict wins. */
    expect(merged.mcqCorrect).toEqual({ 'm1:q1': true, 'm1:q2': false });
    expect(Object.keys(merged.openedModules)).toHaveLength(2);
    expect(Object.keys(merged.cardRatings)).toHaveLength(1);
  });

  it('guest merge, stale-device replace, stats, dedupe and per-user isolation', async () => {
    const userA = `history-a-${Date.now()}`;
    const userB = `history-b-${Date.now()}`;

    /* Account already has progress from another device. */
    await historyService.sync(userA, {
      mode: 'merge',
      state: stateWith({
        mcqAnswers: { 'm1:q3': 2 },
        mcqCorrect: { 'm1:q3': true },
        openedModules: { m2: NOW },
        savedPearls: [
          {
            id: 'pearl-1',
            text: 'High-yield pearl',
            query: 'q',
            track: 'NEET_PG',
            sourceTag: null,
            savedAtISO: NOW,
          },
        ],
      }),
    });

    /* Guest work done before sign-in merges in without losing either side. */
    const merged = await historyService.sync(userA, {
      mode: 'merge',
      state: stateWith({
        mcqAnswers: { 'm1:q1': 0, 'm1:q2': 1 },
        mcqCorrect: { 'm1:q1': true, 'm1:q2': false },
        cardRatings: { 'm1-c1': { rating: 'easy', reviewedAtISO: NOW } },
        openedModules: { m1: NOW },
      }),
    });
    expect(merged.stats).toMatchObject({
      mcqsAnswered: 3,
      mcqsCorrect: 2,
      cardsRated: 1,
      flashcardsReviewed: 1,
      modulesOpened: 2,
      pearlsSaved: 1,
    });
    expect(merged.stats.streakDays).toBeGreaterThanOrEqual(1);
    expect(merged.stats.activeDays).toBeGreaterThanOrEqual(1);

    /* A stale second device `replace` cannot wipe counts; pearl deletion sticks. */
    const replaced = await historyService.sync(userA, {
      mode: 'replace',
      state: stateWith({ mcqAnswers: { 'm1:q1': 0 }, mcqCorrect: { 'm1:q1': true } }),
    });
    expect(replaced.stats).toMatchObject({
      mcqsAnswered: 3,
      mcqsCorrect: 2,
      flashcardsReviewed: 1,
      modulesOpened: 2,
      pearlsSaved: 0,
    });

    /* Re-syncing identical state adds no duplicate timeline events. */
    const before = await historyService.get(userA, 200);
    await historyService.sync(userA, { mode: 'merge', state: before.state });
    const after = await historyService.get(userA, 200);
    expect(after.recentEvents).toHaveLength(before.recentEvents.length);
    expect(after.stats.mcqsAnswered).toBe(3);

    /* Another user sees none of it. */
    const other = await historyService.get(userB, 200);
    expect(other.stats).toMatchObject({ mcqsAnswered: 0, mcqsCorrect: 0, modulesOpened: 0 });
    expect(other.recentEvents).toEqual([]);
  });

  it('appendEvents dedupes retried once-per-item events', async () => {
    const repository = getHistoryRepository();
    const userId = `history-dedupe-${Date.now()}`;
    const event = {
      type: 'mcq_answered' as const,
      moduleId: 'm1',
      itemId: 'q1',
      detail: 'option 1',
      atISO: NOW,
    };
    await repository.appendEvents(userId, [event, event]);
    /* Retry with a fresh timestamp is still the same once-per-item event. */
    await repository.appendEvents(userId, [{ ...event, atISO: new Date(Date.now() + 1000).toISOString() }]);
    const events = await repository.recentEvents(userId, 50);
    expect(events).toHaveLength(1);
  });
});
