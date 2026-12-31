import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { isDatabaseReady } from '../../config/database.js';
import { UserModel, type PasswordDigest } from '../../models/User.js';
import { HttpError } from '../../utils/httpError.js';
import { JsonArrayStore } from './auth.file-store.js';
import type { PublicUser } from './auth.schema.js';

/**
 * Persistence for student accounts.
 * MongoDB is used when connected; otherwise a small JSON file store keeps
 * signup working in local development without a database. Both implementations
 * satisfy the same `UsersRepository` contract, so swapping storage never
 * touches the service layer.
 *
 * Production is the exception: if MongoDB is not connected there, auth fails
 * with 503 instead of silently writing accounts/sessions to ephemeral local
 * files (which would lose them on restart and split state across instances).
 */
export const assertAuthStoreAvailable = (): void => {
  if (!isDatabaseReady() && env.isProduction) {
    if (!env.mongoConfigured) {
      throw new HttpError(
        'AUTH_NOT_CONFIGURED',
        'Sign-in is not configured on the server yet. Please try again later.',
      );
    }
    throw new HttpError(
      'DATABASE_UNAVAILABLE',
      'Sign-in is temporarily unavailable because the server database is unreachable. Please try again in a few minutes.',
    );
  }
};

export interface StoredUser extends PublicUser {
  /** Null for Google-only accounts (no password set). */
  passwordHash: string | null;
  passwordSalt: string | null;
  /** Google `sub` claim once linked; null otherwise. Never exposed publicly. */
  googleId: string | null;
  /** Access-token revocation epoch; see auth.tokens.ts. */
  tokenVersion: number;
}

export interface NewUser {
  email: string;
  displayName: string;
  trackFocus: PublicUser['trackFocus'];
  /** Omit/null for Google-only accounts. */
  passwordHash?: string | null;
  passwordSalt?: string | null;
  emailVerified?: boolean;
  googleId?: string | null;
}

export interface UsersRepository {
  readonly kind: 'mongo' | 'file';
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  findByGoogleId(googleId: string): Promise<StoredUser | null>;
  create(input: NewUser): Promise<StoredUser>;
  /** Sets a new password digest and bumps tokenVersion (revokes access tokens). */
  updatePassword(id: string, digest: PasswordDigest): Promise<StoredUser | null>;
  markEmailVerified(id: string): Promise<StoredUser | null>;
  /**
   * Links a Google identity and marks the email verified. Only call after the
   * provider has verified ownership of the account's email address.
   */
  linkGoogle(id: string, googleId: string): Promise<StoredUser | null>;
  /** Bumps tokenVersion without touching the password (logout-everywhere). */
  incrementTokenVersion(id: string): Promise<StoredUser | null>;
  /** Updates the student's own profile fields (display name / track focus). */
  updateProfile(id: string, input: ProfileUpdate): Promise<StoredUser | null>;
}

/** The only profile fields a student may change about themselves. */
export interface ProfileUpdate {
  displayName?: string;
  trackFocus?: PublicUser['trackFocus'];
}

/* ------------------------------------------------------------------- mongo --- */

interface MongoDoc {
  _id: { toString(): string };
  email: string;
  displayName: string;
  role: PublicUser['role'];
  trackFocus: PublicUser['trackFocus'];
  emailVerified?: boolean;
  googleId?: string | null;
  passwordHash?: string | null;
  passwordSalt?: string | null;
  tokenVersion?: number;
  createdAt?: Date;
}

const SELECT_SECRETS = '+passwordHash +passwordSalt +googleId';

const fromMongo = (doc: MongoDoc): StoredUser => ({
  id: doc._id.toString(),
  email: doc.email,
  displayName: doc.displayName,
  role: doc.role,
  trackFocus: doc.trackFocus,
  /*
   * Legacy migration: accounts created before email verification existed have
   * no `emailVerified` field (lean() applies no defaults). They are treated as
   * verified so existing students are not suddenly nagged/locked into a flow
   * they never started. New accounts always store an explicit boolean.
   */
  emailVerified: doc.emailVerified ?? true,
  googleId: doc.googleId ?? null,
  passwordHash: doc.passwordHash || null,
  passwordSalt: doc.passwordSalt || null,
  tokenVersion: doc.tokenVersion ?? 0,
  createdAtISO: (doc.createdAt ?? new Date()).toISOString(),
});

const isDuplicateKey = (error: unknown): boolean => (error as { code?: number }).code === 11000;

class MongoUsersRepository implements UsersRepository {
  public readonly kind = 'mongo' as const;

  public async findByEmail(email: string): Promise<StoredUser | null> {
    const doc = await UserModel.findOne({ email }).select(SELECT_SECRETS).lean<MongoDoc>();
    return doc ? fromMongo(doc) : null;
  }

  public async findById(id: string): Promise<StoredUser | null> {
    if (!/^[a-f\d]{24}$/i.test(id)) return null;
    const doc = await UserModel.findById(id).select(SELECT_SECRETS).lean<MongoDoc>();
    return doc ? fromMongo(doc) : null;
  }

  public async findByGoogleId(googleId: string): Promise<StoredUser | null> {
    const doc = await UserModel.findOne({ googleId }).select(SELECT_SECRETS).lean<MongoDoc>();
    return doc ? fromMongo(doc) : null;
  }

  public async create(input: NewUser): Promise<StoredUser> {
    try {
      const doc = await UserModel.create({
        email: input.email,
        displayName: input.displayName,
        trackFocus: input.trackFocus,
        role: 'student',
        emailVerified: input.emailVerified ?? false,
        googleId: input.googleId ?? null,
        passwordHash: input.passwordHash ?? null,
        passwordSalt: input.passwordSalt ?? null,
        tokenVersion: 0,
      });
      return fromMongo(doc.toObject() as unknown as MongoDoc);
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new HttpError('CONFLICT', 'An account with this email already exists.');
      }
      throw error;
    }
  }

  private async update(id: string, update: Record<string, unknown>): Promise<StoredUser | null> {
    if (!/^[a-f\d]{24}$/i.test(id)) return null;
    try {
      const doc = await UserModel.findByIdAndUpdate(id, update, { new: true, runValidators: true })
        .select(SELECT_SECRETS)
        .lean<MongoDoc>();
      return doc ? fromMongo(doc) : null;
    } catch (error) {
      if (isDuplicateKey(error)) {
        throw new HttpError('CONFLICT', 'This Google account is already linked to another account.');
      }
      throw error;
    }
  }

  public updatePassword(id: string, digest: PasswordDigest): Promise<StoredUser | null> {
    return this.update(id, { $set: { ...digest }, $inc: { tokenVersion: 1 } });
  }

  public markEmailVerified(id: string): Promise<StoredUser | null> {
    return this.update(id, { $set: { emailVerified: true } });
  }

  public linkGoogle(id: string, googleId: string): Promise<StoredUser | null> {
    return this.update(id, { $set: { googleId, emailVerified: true } });
  }

  public incrementTokenVersion(id: string): Promise<StoredUser | null> {
    return this.update(id, { $inc: { tokenVersion: 1 } });
  }

  public updateProfile(id: string, input: ProfileUpdate): Promise<StoredUser | null> {
    const set: Record<string, unknown> = {};
    if (input.displayName !== undefined) set.displayName = input.displayName;
    if (input.trackFocus !== undefined) set.trackFocus = input.trackFocus;
    return this.update(id, { $set: set });
  }
}

/* -------------------------------------------------------------------- file --- */

/** Legacy file rows may miss newer fields; normalise exactly like Mongo rows. */
const normalizeStoredUser = (row: StoredUser): StoredUser => ({
  ...row,
  emailVerified: row.emailVerified ?? true,
  googleId: row.googleId ?? null,
  passwordHash: row.passwordHash || null,
  passwordSalt: row.passwordSalt || null,
  tokenVersion: row.tokenVersion ?? 0,
});

class FileUsersRepository implements UsersRepository {
  public readonly kind = 'file' as const;
  private readonly store = new JsonArrayStore<StoredUser>(env.AUTH_FILE_STORE_PATH, 'auth', normalizeStoredUser);

  public async findByEmail(email: string): Promise<StoredUser | null> {
    const user = (await this.store.read()).find((row) => row.email === email);
    return user ? { ...user } : null;
  }

  public async findById(id: string): Promise<StoredUser | null> {
    const user = (await this.store.read()).find((row) => row.id === id);
    return user ? { ...user } : null;
  }

  public async findByGoogleId(googleId: string): Promise<StoredUser | null> {
    const user = (await this.store.read()).find((row) => row.googleId === googleId);
    return user ? { ...user } : null;
  }

  public create(input: NewUser): Promise<StoredUser> {
    return this.store.mutate((users) => {
      if (users.some((user) => user.email === input.email)) {
        throw new HttpError('CONFLICT', 'An account with this email already exists.');
      }
      if (input.googleId && users.some((user) => user.googleId === input.googleId)) {
        throw new HttpError('CONFLICT', 'An account with this email already exists.');
      }
      const user: StoredUser = {
        id: randomUUID(),
        email: input.email,
        displayName: input.displayName,
        role: 'student',
        trackFocus: input.trackFocus,
        emailVerified: input.emailVerified ?? false,
        googleId: input.googleId ?? null,
        passwordHash: input.passwordHash ?? null,
        passwordSalt: input.passwordSalt ?? null,
        tokenVersion: 0,
        createdAtISO: new Date().toISOString(),
      };
      users.push(user);
      return { ...user };
    });
  }

  private update(id: string, apply: (user: StoredUser) => void): Promise<StoredUser | null> {
    return this.store.mutate((users) => {
      const user = users.find((row) => row.id === id);
      if (!user) return null;
      apply(user);
      return { ...user };
    });
  }

  public updatePassword(id: string, digest: PasswordDigest): Promise<StoredUser | null> {
    return this.update(id, (user) => {
      user.passwordHash = digest.passwordHash;
      user.passwordSalt = digest.passwordSalt;
      user.tokenVersion += 1;
    });
  }

  public markEmailVerified(id: string): Promise<StoredUser | null> {
    return this.update(id, (user) => {
      user.emailVerified = true;
    });
  }

  public linkGoogle(id: string, googleId: string): Promise<StoredUser | null> {
    return this.store.mutate((users) => {
      if (users.some((row) => row.id !== id && row.googleId === googleId)) {
        throw new HttpError('CONFLICT', 'This Google account is already linked to another account.');
      }
      const user = users.find((row) => row.id === id);
      if (!user) return null;
      user.googleId = googleId;
      user.emailVerified = true;
      return { ...user };
    });
  }

  public incrementTokenVersion(id: string): Promise<StoredUser | null> {
    return this.update(id, (user) => {
      user.tokenVersion += 1;
    });
  }

  public updateProfile(id: string, input: ProfileUpdate): Promise<StoredUser | null> {
    return this.update(id, (user) => {
      if (input.displayName !== undefined) user.displayName = input.displayName;
      if (input.trackFocus !== undefined) user.trackFocus = input.trackFocus;
    });
  }
}

/** Picks the backing store per call so the app follows the database's live state. */
const mongoRepo = new MongoUsersRepository();
const fileRepo = new FileUsersRepository();
export const getUsersRepository = (): UsersRepository => {
  assertAuthStoreAvailable();
  return isDatabaseReady() ? mongoRepo : fileRepo;
};
