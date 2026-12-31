import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

export const AUTH_ACTION_PURPOSES = ['verify_email', 'password_reset'] as const;
export type AuthActionPurpose = (typeof AUTH_ACTION_PURPOSES)[number];

/**
 * AuthActionToken — single-use emailed links (verify email, reset password).
 * Only the SHA-256 hash of the opaque token is stored. Issuing a new token for
 * a purpose invalidates previous unused ones; consuming is atomic, so a link
 * cannot be replayed. `expiresAt` carries a TTL index for cleanup.
 */
const authActionTokenSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    purpose: { type: String, required: true, enum: AUTH_ACTION_PURPOSES, index: true },
    /** SHA-256 hex of the opaque token. Never the token itself. */
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    usedAt: { type: Date, default: null },
    /** Set when a newer token for the same purpose supersedes this one. */
    invalidatedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

authActionTokenSchema.index({ userId: 1, purpose: 1, usedAt: 1 });

export type AuthActionTokenAttrs = InferSchemaType<typeof authActionTokenSchema>;

export const AuthActionTokenModel: Model<AuthActionTokenAttrs> =
  (mongoose.models.AuthActionToken as Model<AuthActionTokenAttrs> | undefined) ??
  model<AuthActionTokenAttrs>('AuthActionToken', authActionTokenSchema);
