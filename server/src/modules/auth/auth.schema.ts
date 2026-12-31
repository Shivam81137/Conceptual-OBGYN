import { z } from 'zod';
import { TRACK_IDS } from '../tracks/tracks.schema.js';

/** Auth payload contracts. Mirrored on the client in `client/src/types/auth.ts`. */

const email = z.string().trim().toLowerCase().email('Enter a valid email address.').max(254);

const password = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), {
    message: 'Password must include at least one letter and one number.',
  });

/** Opaque emailed token (base64url, 32 random bytes → 43 chars). */
const actionToken = z.string().trim().min(10, 'This link is invalid.').max(512);

/** Display name is required at signup and validated identically on profile update. */
const displayName = z
  .string()
  .trim()
  .min(2, 'Enter your name.')
  .max(80, 'Name must be at most 80 characters.');

export const signupBodySchema = z.object({
  displayName,
  email,
  password,
  trackFocus: z.enum(TRACK_IDS).default('NEET_PG'),
});
export type SignupBody = z.infer<typeof signupBodySchema>;

/**
 * PATCH /auth/me — a student edits their own display name and/or track focus.
 * At least one field is required; unknown fields (email, role, …) are stripped
 * by zod and can never be changed through this endpoint.
 */
export const updateProfileBodySchema = z
  .object({
    displayName: displayName.optional(),
    trackFocus: z.enum(TRACK_IDS).optional(),
  })
  .refine((body) => body.displayName !== undefined || body.trackFocus !== undefined, {
    message: 'Nothing to update: send displayName and/or trackFocus.',
  });
export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;

export const loginBodySchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password.').max(128),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const verifyEmailBodySchema = z.object({ token: actionToken });
export type VerifyEmailBody = z.infer<typeof verifyEmailBodySchema>;

/** Shared by resend-verification and forgot-password (both answer `{ok:true}`). */
export const emailOnlyBodySchema = z.object({ email });
export type EmailOnlyBody = z.infer<typeof emailOnlyBodySchema>;

export const resetPasswordBodySchema = z.object({ token: actionToken, password });
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;

export const changePasswordBodySchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.').max(128),
  newPassword: password,
});
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;

export type UserRole = 'student' | 'mentor' | 'admin';

/** Public (password-free) view of a student account. */
export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  trackFocus: (typeof TRACK_IDS)[number];
  /**
   * False until the emailed verification link is used (Google sign-ins are
   * verified by Google). Unverified accounts may still sign in — this flag
   * drives the client's "verify your email" prompt, not access control.
   * Legacy accounts created before verification existed report `true`.
   */
  emailVerified: boolean;
  createdAtISO: string;
}

/**
 * What signup/login/refresh return. `token` is a short-lived (15-minute)
 * access JWT held in memory by the client; the long-lived rotating refresh
 * token travels only in the HttpOnly cookie and is never in this payload.
 */
export interface AuthSession {
  token: string;
  expiresAtISO: string;
  user: PublicUser;
}
