import { API_BASE_URL, AUTH_REQUEST_TIMEOUT_MS, apiRequest, type RequestOptions } from '@/api/client';
import {
  authConfigSchema,
  authSessionSchema,
  meSchema,
  okSchema,
  type AuthConfig,
  type AuthSession,
  type LoginForm,
  type ProfileForm,
  type PublicUser,
  type SignupForm,
} from '@/types/auth';
import { apiEnvelopeSchema } from '@/types/tracks';

/**
 * Auth endpoints — the only place that talks to `/auth/*`.
 *
 * Every call sends `credentials: 'include'`: signup/login/refresh set or rotate
 * the HttpOnly refresh cookie, logout clears it, and the Bearer calls stay on
 * the same credentialed footing. The access token in the response body is kept
 * in memory only (see `useAuthStore`).
 */

const sessionEnvelope = apiEnvelopeSchema(authSessionSchema);
const meEnvelope = apiEnvelopeSchema(meSchema);
const configEnvelope = apiEnvelopeSchema(authConfigSchema);
const okEnvelope = apiEnvelopeSchema(okSchema);

const post = (body: unknown, headers?: Record<string, string>): RequestOptions => ({
  method: 'POST',
  body: JSON.stringify(body),
  headers,
  credentials: 'include',
  timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
});

const bearer = (token: string): Record<string, string> => ({ Authorization: `Bearer ${token}` });

export const fetchAuthConfig = async (): Promise<AuthConfig> =>
  (
    await apiRequest('/auth/config', configEnvelope, {
      credentials: 'include',
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
    })
  ).data;

export const signup = async (form: SignupForm): Promise<AuthSession> =>
  (await apiRequest('/auth/signup', sessionEnvelope, post(form))).data;

export const login = async (form: LoginForm): Promise<AuthSession> =>
  (await apiRequest('/auth/login', sessionEnvelope, post(form))).data;

/** Exchanges the refresh cookie for a fresh access token (rotates the cookie). */
export const refreshSession = async (): Promise<AuthSession> =>
  (await apiRequest('/auth/refresh', sessionEnvelope, post({}))).data;

/** Revokes the current refresh session and clears its cookie. */
export const logout = async (): Promise<void> => {
  await apiRequest('/auth/logout', okEnvelope, post({}));
};

/** Revokes every session for the account (all devices). */
export const logoutAll = async (token: string): Promise<void> => {
  await apiRequest('/auth/logout-all', okEnvelope, post({}, bearer(token)));
};

export const fetchMe = async (token: string): Promise<PublicUser> =>
  (
    await apiRequest('/auth/me', meEnvelope, {
      headers: bearer(token),
      credentials: 'include',
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
    })
  ).data.user;

/** Updates display name / track focus (`PATCH /auth/me`); returns the fresh profile. */
export const updateProfile = async (token: string, form: ProfileForm): Promise<PublicUser> =>
  (
    await apiRequest('/auth/me', meEnvelope, {
      method: 'PATCH',
      body: JSON.stringify(form),
      headers: bearer(token),
      credentials: 'include',
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
    })
  ).data.user;

export const verifyEmail = async (token: string): Promise<void> => {
  await apiRequest('/auth/verify-email', okEnvelope, post({ token }));
};

export const resendVerification = async (email: string): Promise<void> => {
  await apiRequest('/auth/resend-verification', okEnvelope, post({ email }));
};

export const forgotPassword = async (email: string): Promise<void> => {
  await apiRequest('/auth/forgot-password', okEnvelope, post({ email }));
};

/** Resets the password; the server revokes all existing sessions. */
export const resetPassword = async (token: string, password: string): Promise<void> => {
  await apiRequest('/auth/reset-password', okEnvelope, post({ token, password }));
};

/** Changes the password; the server revokes all sessions, so sign in again after. */
export const changePassword = async (
  token: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> => {
  await apiRequest('/auth/change-password', okEnvelope, post({ currentPassword, newPassword }, bearer(token)));
};

/** Full-page redirect target that starts the Google OAuth flow on the API. */
export const googleSignInUrl = (): string => `${API_BASE_URL}/auth/google`;
