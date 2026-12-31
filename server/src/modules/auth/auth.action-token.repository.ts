import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { isDatabaseReady } from '../../config/database.js';
import { AuthActionTokenModel, type AuthActionPurpose } from '../../models/AuthActionToken.js';
import { JsonArrayStore } from './auth.file-store.js';
import { assertAuthStoreAvailable } from './auth.repository.js';

export type { AuthActionPurpose };

/**
 * Persistence for single-use emailed tokens (verify email / reset password).
 * MongoDB when connected, JSON file in local development, 503 in production
 * without MongoDB. Only token hashes are stored.
 */

export interface StoredActionToken {
  id: string;
  userId: string;
  purpose: AuthActionPurpose;
  tokenHash: string;
  expiresAtISO: string;
  usedAtISO: string | null;
  invalidatedAtISO: string | null;
  createdAtISO: string;
}

export interface NewActionToken {
  userId: string;
  purpose: AuthActionPurpose;
  tokenHash: string;
  expiresAtISO: string;
}

export interface ActionTokensRepository {
  readonly kind: 'mongo' | 'file';
  create(input: NewActionToken): Promise<StoredActionToken>;
  findByTokenHash(tokenHash: string): Promise<StoredActionToken | null>;
  /** Invalidates every unused token of a purpose (called before issuing a new one). */
  invalidateUnused(userId: string, purpose: AuthActionPurpose): Promise<void>;
  /**
   * Atomically marks a token used if it is still unused, not invalidated and
   * not expired at `nowISO`. Returns false when the link is dead/replayed.
   */
  consumeIfUsable(id: string, nowISO: string): Promise<boolean>;
}

/* ------------------------------------------------------------------- mongo --- */

interface MongoDoc {
  _id: { toString(): string };
  userId: string;
  purpose: AuthActionPurpose;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date | null;
  invalidatedAt?: Date | null;
  createdAt?: Date;
}

const fromMongo = (doc: MongoDoc): StoredActionToken => ({
  id: doc._id.toString(),
  userId: doc.userId,
  purpose: doc.purpose,
  tokenHash: doc.tokenHash,
  expiresAtISO: doc.expiresAt.toISOString(),
  usedAtISO: doc.usedAt ? doc.usedAt.toISOString() : null,
  invalidatedAtISO: doc.invalidatedAt ? doc.invalidatedAt.toISOString() : null,
  createdAtISO: (doc.createdAt ?? new Date()).toISOString(),
});

class MongoActionTokensRepository implements ActionTokensRepository {
  public readonly kind = 'mongo' as const;

  public async create(input: NewActionToken): Promise<StoredActionToken> {
    const doc = await AuthActionTokenModel.create({
      userId: input.userId,
      purpose: input.purpose,
      tokenHash: input.tokenHash,
      expiresAt: new Date(input.expiresAtISO),
      usedAt: null,
      invalidatedAt: null,
    });
    return fromMongo(doc.toObject() as unknown as MongoDoc);
  }

  public async findByTokenHash(tokenHash: string): Promise<StoredActionToken | null> {
    const doc = await AuthActionTokenModel.findOne({ tokenHash }).lean<MongoDoc>();
    return doc ? fromMongo(doc) : null;
  }

  public async invalidateUnused(userId: string, purpose: AuthActionPurpose): Promise<void> {
    await AuthActionTokenModel.updateMany(
      { userId, purpose, usedAt: null, invalidatedAt: null },
      { $set: { invalidatedAt: new Date() } },
    );
  }

  public async consumeIfUsable(id: string, nowISO: string): Promise<boolean> {
    if (!/^[a-f\d]{24}$/i.test(id)) return false;
    const now = new Date(nowISO);
    const doc = await AuthActionTokenModel.findOneAndUpdate(
      { _id: id, usedAt: null, invalidatedAt: null, expiresAt: { $gt: now } },
      { $set: { usedAt: now } },
      { new: true },
    ).lean<MongoDoc>();
    return doc !== null;
  }
}

/* -------------------------------------------------------------------- file --- */

class FileActionTokensRepository implements ActionTokensRepository {
  public readonly kind = 'file' as const;
  private readonly store = new JsonArrayStore<StoredActionToken>(
    env.AUTH_ACTION_TOKEN_FILE_STORE_PATH,
    'auth action tokens',
  );

  public create(input: NewActionToken): Promise<StoredActionToken> {
    return this.store.mutate((tokens) => {
      const token: StoredActionToken = {
        id: randomUUID(),
        userId: input.userId,
        purpose: input.purpose,
        tokenHash: input.tokenHash,
        expiresAtISO: input.expiresAtISO,
        usedAtISO: null,
        invalidatedAtISO: null,
        createdAtISO: new Date().toISOString(),
      };
      tokens.push(token);
      return { ...token };
    });
  }

  public async findByTokenHash(tokenHash: string): Promise<StoredActionToken | null> {
    const token = (await this.store.read()).find((row) => row.tokenHash === tokenHash);
    return token ? { ...token } : null;
  }

  public invalidateUnused(userId: string, purpose: AuthActionPurpose): Promise<void> {
    return this.store.mutate((tokens) => {
      const now = new Date().toISOString();
      for (const token of tokens) {
        if (
          token.userId === userId &&
          token.purpose === purpose &&
          token.usedAtISO === null &&
          token.invalidatedAtISO === null
        ) {
          token.invalidatedAtISO = now;
        }
      }
    });
  }

  public consumeIfUsable(id: string, nowISO: string): Promise<boolean> {
    return this.store.mutate((tokens) => {
      const token = tokens.find((row) => row.id === id);
      if (!token || token.usedAtISO !== null || token.invalidatedAtISO !== null) return false;
      if (Date.parse(token.expiresAtISO) <= Date.parse(nowISO)) return false;
      token.usedAtISO = nowISO;
      return true;
    });
  }
}

const mongoRepo = new MongoActionTokensRepository();
const fileRepo = new FileActionTokensRepository();
export const getActionTokensRepository = (): ActionTokensRepository => {
  assertAuthStoreAvailable();
  return isDatabaseReady() ? mongoRepo : fileRepo;
};
