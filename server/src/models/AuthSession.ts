import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

/**
 * AuthSession — one rotating refresh-token grant.
 *
 * The browser holds an opaque random token in an HttpOnly cookie; only its
 * SHA-256 hash is stored here, so a database leak does not leak usable
 * sessions. Every refresh revokes the presented row (`revokedAt`,
 * `replacedById`) and issues a successor in the same `familyId`. Presenting an
 * already-revoked token is treated as theft: the whole family is revoked.
 * `expiresAt` carries a TTL index so dead rows clean themselves up.
 */
const authSessionSchema = new Schema(
  {
    /** Owner. Stored as a string so file-store (UUID) and Mongo ids share code. */
    userId: { type: String, required: true, index: true },
    /** Rotation lineage: one family per sign-in (per device/browser). */
    familyId: { type: String, required: true, index: true },
    /** SHA-256 hex of the opaque refresh token. Never the token itself. */
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    revokedAt: { type: Date, default: null },
    /** Id of the successor session created when this one was rotated. */
    replacedById: { type: String, default: null },
    /** Truncated User-Agent at issue time, for session auditing. */
    userAgent: { type: String, default: null, maxlength: 512 },
  },
  { timestamps: true, versionKey: false },
);

authSessionSchema.index({ userId: 1, revokedAt: 1 });

export type AuthSessionAttrs = InferSchemaType<typeof authSessionSchema>;

export const AuthSessionModel: Model<AuthSessionAttrs> =
  (mongoose.models.AuthSession as Model<AuthSessionAttrs> | undefined) ??
  model<AuthSessionAttrs>('AuthSession', authSessionSchema);
