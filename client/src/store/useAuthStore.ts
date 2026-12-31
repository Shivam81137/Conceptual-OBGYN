import { create } from 'zustand';
import { logout, logoutAll, refreshSession } from '@/api/auth';
import { ApiError } from '@/api/client';
import type { AuthSession, PublicUser } from '@/types/auth';

export type AuthDialogMode = 'signup' | 'login' | 'forgot' | 'reset' | 'verify' | 'account';
export type AuthNoticeTone = 'info' | 'success' | 'error';

export interface OpenDialogOptions {
  notice?: string;
  noticeTone?: AuthNoticeTone;
  /** One-time token carried by an email link (verify / reset modes). */
  pendingToken?: string;
}

/** Pre-production builds persisted the session here; it must never survive. */
export const LEGACY_AUTH_STORAGE_KEY = 'obgyn-auth';

export const clearLegacyAuthStorage = (): void => {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
  } catch {
    /* storage unavailable (private mode, SSR) — nothing to clear */
  }
};

/* Purge the legacy persisted token as soon as this module loads. */
clearLegacyAuthStorage();

/** Refresh proactively when the access token has less than this long to live. */
const REFRESH_SKEW_MS = 60_000;

/** Single-flight guard: concurrent refreshes share one network call. */
let refreshInFlight: Promise<string | null> | null = null;
let initialized = false;

const googleErrorMessage = (code: string): string => {
  switch (code) {
    case 'access_denied':
    case 'cancelled':
    case 'canceled':
      return 'Google sign-in was cancelled. You can try again or sign in with email.';
    case 'google_disabled':
    case 'not_configured':
    case 'provider_disabled':
      return 'Google sign-in is not available right now. Please sign in with email.';
    case 'email_exists':
    case 'account_exists':
    case 'email_taken':
      return 'An account with that email already exists. Sign in with your password instead.';
    case 'email_unverified':
      return 'Your Google email is not verified, so we could not sign you in.';
    default:
      return 'Google sign-in did not complete. Please try again or sign in with email.';
  }
};

interface AuthState {
  /** Short-lived access JWT — memory only, never persisted. */
  token: string | null;
  expiresAtISO: string | null;
  user: PublicUser | null;
  dialogOpen: boolean;
  dialogMode: AuthDialogMode;
  /** One-time token from a verify/reset email link, held only while the dialog uses it. */
  pendingToken: string | null;
  notice: string | null;
  noticeTone: AuthNoticeTone;
  openDialog: (mode?: AuthDialogMode, options?: OpenDialogOptions) => void;
  closeDialog: () => void;
  setSession: (session: AuthSession, options?: { closeDialog?: boolean }) => void;
  /** Applies a profile edit (name/track) immediately; ignored for a different user. */
  updateUser: (user: PublicUser) => void;
  /** Clears the local session only (server sessions already revoked, e.g. after a password change). */
  clearSession: () => void;
  /** Revokes the refresh cookie server-side; always clears the local session. */
  signOut: () => Promise<void>;
  /** Revokes every session on all devices. Resolves false (session kept) when the server call fails. */
  signOutEverywhere: () => Promise<boolean>;
  /**
   * Restores the session from the refresh cookie. A 401 or a network error
   * simply leaves the student signed out — this never throws.
   */
  refresh: () => Promise<void>;
  /**
   * Returns a usable access token, refreshing (single-flight) when it is
   * missing, expiring within 60s, or `force` is set. A 401 from refresh
   * clears the session; a network error keeps the profile and falls back to
   * the current token while it is still valid.
   */
  ensureFreshToken: (force?: boolean) => Promise<string | null>;
  /**
   * Startup: purge legacy storage, handle auth URL params (verify/reset
   * email links, Google return), then restore the session. Runs once.
   */
  initialize: () => Promise<void>;
}

/**
 * Student session. Nothing is persisted: the access token and profile live in
 * memory, and the refresh token lives only in the server's HttpOnly cookie.
 * Reloading the page restores the session via `POST /auth/refresh`.
 */
export const useAuthStore = create<AuthState>()((set, get) => {
  const clearSessionFields = (): void => set({ token: null, expiresAtISO: null, user: null });

  const doRefresh = (): Promise<string | null> => {
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async (): Promise<string | null> => {
      try {
        const session = await refreshSession();
        set({ token: session.token, expiresAtISO: session.expiresAtISO, user: session.user });
        return session.token;
      } catch (error) {
        /* Only an explicit 401 ends the session; offline/5xx keeps the profile. */
        if (error instanceof ApiError && error.status === 401) clearSessionFields();
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
    return refreshInFlight;
  };

  return {
    token: null,
    expiresAtISO: null,
    user: null,
    dialogOpen: false,
    dialogMode: 'signup',
    pendingToken: null,
    notice: null,
    noticeTone: 'info',

    openDialog: (mode = 'signup', options) => {
      /* A signed-in student asking for login/signup lands on their account. */
      const resolvedMode = get().user && (mode === 'login' || mode === 'signup') ? 'account' : mode;
      set({
        dialogOpen: true,
        dialogMode: resolvedMode,
        pendingToken: options?.pendingToken ?? null,
        notice: options?.notice ?? null,
        noticeTone: options?.noticeTone ?? 'info',
      });
    },

    closeDialog: () => set({ dialogOpen: false, pendingToken: null, notice: null }),

    setSession: (session, options) =>
      set({
        token: session.token,
        expiresAtISO: session.expiresAtISO,
        user: session.user,
        ...(options?.closeDialog === false ? {} : { dialogOpen: false, pendingToken: null, notice: null }),
      }),

    updateUser: (user) => {
      if (get().user?.id === user.id) set({ user });
    },

    clearSession: () => clearSessionFields(),

    signOut: async () => {
      try {
        await logout();
      } catch {
        /* Cookie may already be gone or the network down — clear locally regardless. */
      } finally {
        clearSessionFields();
        set({ dialogOpen: false, pendingToken: null, notice: null });
      }
    },

    signOutEverywhere: async () => {
      const token = await get().ensureFreshToken();
      if (!token) {
        /* Session already invalid (and cleared by the failed refresh). */
        clearSessionFields();
        set({ dialogOpen: false, pendingToken: null, notice: null });
        return true;
      }
      try {
        await logoutAll(token);
      } catch {
        return false;
      }
      clearSessionFields();
      set({ dialogOpen: false, pendingToken: null, notice: null });
      return true;
    },

    refresh: async () => {
      await doRefresh();
    },

    ensureFreshToken: async (force = false) => {
      const { token, expiresAtISO } = get();
      const expiresAt = expiresAtISO ? Date.parse(expiresAtISO) : Number.NaN;
      if (!force && token && Number.isFinite(expiresAt) && expiresAt - Date.now() > REFRESH_SKEW_MS) {
        return token;
      }
      const refreshed = await doRefresh();
      if (refreshed) return refreshed;
      /* Refresh failed without a 401 (offline/5xx): the current token may still work. */
      const current = get();
      const currentExpiry = current.expiresAtISO ? Date.parse(current.expiresAtISO) : Number.NaN;
      return current.token && Number.isFinite(currentExpiry) && currentExpiry > Date.now() ? current.token : null;
    },

    initialize: async () => {
      if (initialized) return;
      initialized = true;
      clearLegacyAuthStorage();
      if (typeof window === 'undefined') return;

      const params = new URLSearchParams(window.location.search);
      const verifyToken = params.get('verify_token');
      const resetToken = params.get('reset_token');
      const authParam = params.get('auth');
      const authError = params.get('auth_error');

      if (verifyToken || resetToken || authParam || authError) {
        /* One-time tokens must not linger in the address bar or history. */
        for (const key of ['verify_token', 'reset_token', 'auth', 'auth_error']) params.delete(key);
        const query = params.toString();
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
        );
      }

      if (verifyToken) {
        get().openDialog('verify', { pendingToken: verifyToken });
        void get().refresh();
        return;
      }
      if (resetToken) {
        /* No background refresh: completing the reset revokes all sessions. */
        get().openDialog('reset', { pendingToken: resetToken });
        return;
      }
      if (authError) {
        get().openDialog('login', { notice: googleErrorMessage(authError), noticeTone: 'error' });
        void get().refresh();
        return;
      }
      if (authParam === 'google') {
        const token = await doRefresh();
        if (!token && !get().user) {
          get().openDialog('login', {
            notice: 'Google sign-in did not complete. Please try again or sign in with email.',
            noticeTone: 'error',
          });
        }
        return;
      }
      await get().refresh();
    },
  };
});
