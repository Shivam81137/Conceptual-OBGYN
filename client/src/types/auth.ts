import { z } from 'zod';
import { trackIdSchema } from '@/types/tracks';

/**
 * Auth contracts. Mirrors the server auth module; the server is the source of
 * truth, this copy validates responses at the edge and powers instant
 * client-side form feedback.
 *
 * Session model: `token` is a short-lived (15-minute) access JWT kept only in
 * memory. The long-lived refresh token never reaches JS — it lives in an
 * HttpOnly cookie and is rotated by `POST /auth/refresh`.
 */

export const publicUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  displayName: z.string().min(1),
  role: z.enum(['student', 'mentor', 'admin']),
  trackFocus: trackIdSchema,
  createdAtISO: z.string(),
  emailVerified: z.boolean(),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const authSessionSchema = z.object({
  token: z.string().min(1),
  expiresAtISO: z.string(),
  user: publicUserSchema,
});
export type AuthSession = z.infer<typeof authSessionSchema>;

export const meSchema = z.object({ user: publicUserSchema });

/** `GET /auth/config` — which optional sign-in providers the server offers. */
export const authConfigSchema = z.object({ googleEnabled: z.boolean() });
export type AuthConfig = z.infer<typeof authConfigSchema>;

/** `{ ok: true }` acknowledgements (logout, verify, reset, …). Extra fields are ignored. */
export const okSchema = z.object({ ok: z.literal(true) });
export type OkResponse = z.infer<typeof okSchema>;

/** Form-level validation (same rules the server enforces). */

const emailField = z.string().trim().email('Enter a valid email address.');

const newPasswordField = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), 'Include a letter and a number.');

export const displayNameField = z
  .string()
  .trim()
  .min(2, 'Enter your name.')
  .max(80, 'Keep your name under 80 characters.')
  .refine((value) => /[A-Za-z]/.test(value), 'Enter your name.');

export const signupFormSchema = z.object({
  displayName: displayNameField,
  email: emailField,
  password: newPasswordField,
  trackFocus: trackIdSchema,
});
export type SignupForm = z.infer<typeof signupFormSchema>;

export const loginFormSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Enter your password.'),
});
export type LoginForm = z.infer<typeof loginFormSchema>;

export const forgotPasswordFormSchema = z.object({ email: emailField });
export type ForgotPasswordForm = z.infer<typeof forgotPasswordFormSchema>;

export const resetPasswordFormSchema = z
  .object({
    password: newPasswordField,
    confirmPassword: z.string().min(1, 'Repeat your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });
export type ResetPasswordForm = z.infer<typeof resetPasswordFormSchema>;

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: newPasswordField,
    confirmPassword: z.string().min(1, 'Repeat your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: 'Choose a password different from your current one.',
    path: ['newPassword'],
  });
export type ChangePasswordForm = z.infer<typeof changePasswordFormSchema>;

/** Editable profile fields (`PATCH /auth/me`). */
export const profileFormSchema = z.object({
  displayName: displayNameField,
  trackFocus: trackIdSchema,
});
export type ProfileForm = z.infer<typeof profileFormSchema>;

/** First name for greetings ("Saved to your account, Asha"). */
export const firstNameOf = (displayName: string): string =>
  displayName.trim().split(/\s+/)[0] ?? displayName;
