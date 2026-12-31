import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicUser } from '@/types/auth';

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock('@/api/client', () => ({
  API_BASE_URL: 'https://api.example.com/api/v1',
  AUTH_REQUEST_TIMEOUT_MS: 30_000,
  apiRequest: mocks.apiRequest,
}));

import {
  fetchAuthConfig,
  fetchMe,
  forgotPassword,
  login,
  refreshSession,
  resetPassword,
  signup,
  updateProfile,
  verifyEmail,
} from './auth';
import { fetchHistory, syncHistory } from './history';

const user: PublicUser = {
  id: 'user-1',
  email: 'asha@example.com',
  displayName: 'Asha Rao',
  role: 'student',
  trackFocus: 'NEET_PG',
  createdAtISO: '2026-01-01T00:00:00.000Z',
  emailVerified: true,
};

beforeEach(() => {
  mocks.apiRequest.mockReset();
  mocks.apiRequest.mockResolvedValue({
    data: { token: 't', expiresAtISO: '2026-01-01T00:15:00.000Z', user, googleEnabled: false, ok: true },
  });
});

const lastCall = () => mocks.apiRequest.mock.calls.at(-1) as [string, unknown, Record<string, unknown>];

describe('auth/history requests survive a cold start', () => {
  it('every auth call uses the 30s budget, not the 6.5s content default', async () => {
    await login({ email: 'asha@example.com', password: 'secret123' });
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await signup({ displayName: 'Asha Rao', email: 'asha@example.com', password: 'secret123', trackFocus: 'NEET_PG' });
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await refreshSession();
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await forgotPassword('asha@example.com');
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await resetPassword('token', 'secret123');
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await verifyEmail('token');
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await fetchAuthConfig();
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await fetchMe('t');
    expect(lastCall()[2].timeoutMs).toBe(30_000);
  });

  it('history fetch/sync use the 30s budget too', async () => {
    mocks.apiRequest.mockResolvedValue({
      data: {
        state: { cardRatings: {}, mcqAnswers: {}, openedModules: {}, lastModuleByTrack: {}, savedPearls: [] },
        stats: {
          cardsRated: 0,
          mcqsAnswered: 0,
          modulesOpened: 0,
          pearlsSaved: 0,
          activeDays: 0,
          streakDays: 0,
          lastActiveISO: null,
        },
        recentEvents: [],
      },
    });
    await fetchHistory('t');
    expect(lastCall()[2].timeoutMs).toBe(30_000);
    await syncHistory('t', 'merge', {
      cardRatings: {},
      mcqAnswers: {},
      mcqCorrect: {},
      openedModules: {},
      lastModuleByTrack: {},
      savedPearls: [],
    });
    expect(lastCall()[2].timeoutMs).toBe(30_000);
  });
});

describe('updateProfile', () => {
  it('PATCHes /auth/me with name + track and returns the fresh user', async () => {
    const updated = await updateProfile('t', { displayName: 'Asha R.', trackFocus: 'NEET_UG' });
    const [path, , options] = lastCall();
    expect(path).toBe('/auth/me');
    expect(options.method).toBe('PATCH');
    expect(JSON.parse(options.body as string)).toEqual({ displayName: 'Asha R.', trackFocus: 'NEET_UG' });
    expect(options.credentials).toBe('include');
    expect(updated.displayName).toBe('Asha Rao');
  });
});
