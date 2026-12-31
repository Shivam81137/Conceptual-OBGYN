import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/client';
import type { AuthSession } from '@/types/auth';
import type { useAuthStore as UseAuthStore } from './useAuthStore';

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  logoutAll: vi.fn(),
  refreshSession: vi.fn(),
}));
vi.mock('@/api/auth', () => mocks);

let useAuthStore: typeof UseAuthStore;
let clearLegacyAuthStorage: () => void;
let legacyClearedOnImport = false;
const storageBacking = new Map<string, string>();

const session = (token: string, expiresInMs: number): AuthSession => ({
  token,
  expiresAtISO: new Date(Date.now() + expiresInMs).toISOString(),
  user: {
    id: 'user-1',
    email: 'asha@example.com',
    displayName: 'Asha Rao',
    role: 'student',
    trackFocus: 'NEET_PG',
    createdAtISO: '2026-01-01T00:00:00.000Z',
    emailVerified: true,
  },
});

beforeAll(async () => {
  /* Seed the legacy persisted session; importing the store must purge it. */
  storageBacking.set('obgyn-auth', JSON.stringify({ state: { token: 'legacy-token' } }));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storageBacking.get(key) ?? null,
    setItem: (key: string, value: string) => storageBacking.set(key, value),
    removeItem: (key: string) => storageBacking.delete(key),
  });
  ({ useAuthStore, clearLegacyAuthStorage } = await import('./useAuthStore'));
  legacyClearedOnImport = !storageBacking.has('obgyn-auth');
});

beforeEach(() => {
  mocks.logout.mockReset();
  mocks.logoutAll.mockReset();
  mocks.refreshSession.mockReset();
  useAuthStore.setState({
    token: null,
    expiresAtISO: null,
    user: null,
    dialogOpen: false,
    dialogMode: 'signup',
    pendingToken: null,
    notice: null,
  });
});

describe('legacy storage', () => {
  it('purges the persisted obgyn-auth key on module init', () => {
    expect(legacyClearedOnImport).toBe(true);
  });

  it('clearLegacyAuthStorage removes the key again if it reappears', () => {
    storageBacking.set('obgyn-auth', 'stale');
    clearLegacyAuthStorage();
    expect(storageBacking.has('obgyn-auth')).toBe(false);
  });
});

describe('ensureFreshToken', () => {
  it('returns the current token without refreshing while it is comfortably valid', async () => {
    useAuthStore.getState().setSession(session('current', 10 * 60_000));
    await expect(useAuthStore.getState().ensureFreshToken()).resolves.toBe('current');
    expect(mocks.refreshSession).not.toHaveBeenCalled();
  });

  it('refreshes single-flight when the token is expiring within 60s', async () => {
    useAuthStore.getState().setSession(session('old', 30_000));
    let resolveRefresh: (value: AuthSession) => void = () => undefined;
    mocks.refreshSession.mockImplementation(
      () =>
        new Promise<AuthSession>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const first = useAuthStore.getState().ensureFreshToken();
    const second = useAuthStore.getState().ensureFreshToken();
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);

    resolveRefresh(session('new', 15 * 60_000));
    await expect(first).resolves.toBe('new');
    await expect(second).resolves.toBe('new');
    expect(useAuthStore.getState().token).toBe('new');
    expect(useAuthStore.getState().user?.email).toBe('asha@example.com');
  });

  it('forces a refresh even when the token is still valid', async () => {
    useAuthStore.getState().setSession(session('current', 10 * 60_000));
    mocks.refreshSession.mockResolvedValue(session('rotated', 15 * 60_000));
    await expect(useAuthStore.getState().ensureFreshToken(true)).resolves.toBe('rotated');
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
  });

  it('clears the session and returns null when refresh is rejected with 401', async () => {
    useAuthStore.getState().setSession(session('old', 30_000));
    mocks.refreshSession.mockRejectedValue(new ApiError('Session expired', { status: 401 }));
    await expect(useAuthStore.getState().ensureFreshToken()).resolves.toBeNull();
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('keeps the profile on a network error and returns null for an expired token', async () => {
    useAuthStore.getState().setSession(session('old', -1_000));
    mocks.refreshSession.mockRejectedValue(new ApiError('Network failed', { status: 0, code: 'NETWORK_ERROR' }));
    await expect(useAuthStore.getState().ensureFreshToken()).resolves.toBeNull();
    expect(useAuthStore.getState().user?.id).toBe('user-1');
  });
});

describe('refresh / signOut', () => {
  it('refresh stays signed out silently on 401', async () => {
    mocks.refreshSession.mockRejectedValue(new ApiError('No session', { status: 401 }));
    await expect(useAuthStore.getState().refresh()).resolves.toBeUndefined();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('refresh restores the session from the cookie', async () => {
    mocks.refreshSession.mockResolvedValue(session('restored', 15 * 60_000));
    await useAuthStore.getState().refresh();
    expect(useAuthStore.getState().token).toBe('restored');
  });

  it('signOut calls the server and always clears locally, even on failure', async () => {
    useAuthStore.getState().setSession(session('current', 10 * 60_000));
    mocks.logout.mockRejectedValue(new ApiError('Network failed', { status: 0 }));
    await useAuthStore.getState().signOut();
    expect(mocks.logout).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().token).toBeNull();
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('signOutEverywhere keeps the session when the server call fails', async () => {
    useAuthStore.getState().setSession(session('current', 10 * 60_000));
    mocks.logoutAll.mockRejectedValue(new ApiError('Network failed', { status: 0 }));
    await expect(useAuthStore.getState().signOutEverywhere()).resolves.toBe(false);
    expect(mocks.logoutAll).toHaveBeenCalledWith('current');
    expect(useAuthStore.getState().user?.id).toBe('user-1');
  });
});

describe('initialize URL params', () => {
  it('opens login with a friendly notice on auth_error and strips only auth params', async () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      location: { search: '?auth_error=access_denied&utm=keep', pathname: '/', hash: '' },
      history: { replaceState },
    });
    mocks.refreshSession.mockRejectedValue(new ApiError('No session', { status: 401 }));

    await useAuthStore.getState().initialize();

    expect(replaceState).toHaveBeenCalledWith(null, '', '/?utm=keep');
    const state = useAuthStore.getState();
    expect(state.dialogOpen).toBe(true);
    expect(state.dialogMode).toBe('login');
    expect(state.notice).toContain('cancelled');
    expect(state.noticeTone).toBe('error');
    vi.unstubAllGlobals();
  });
});

describe('updateUser (profile edit)', () => {
  it('applies the edited name/track immediately for the same user', () => {
    useAuthStore.getState().setSession(session('current', 10 * 60_000));
    const current = useAuthStore.getState().user;
    if (!current) throw new Error('expected a signed-in user');
    useAuthStore.getState().updateUser({ ...current, displayName: 'Asha R.', trackFocus: 'NEET_UG' });
    expect(useAuthStore.getState().user?.displayName).toBe('Asha R.');
    expect(useAuthStore.getState().user?.trackFocus).toBe('NEET_UG');
  });

  it('ignores a profile payload for a different user', () => {
    useAuthStore.getState().setSession(session('current', 10 * 60_000));
    const current = useAuthStore.getState().user;
    if (!current) throw new Error('expected a signed-in user');
    useAuthStore.getState().updateUser({ ...current, id: 'someone-else', displayName: 'Nope' });
    expect(useAuthStore.getState().user?.displayName).toBe('Asha Rao');
  });
});
