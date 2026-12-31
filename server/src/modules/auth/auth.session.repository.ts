import { randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { isDatabaseReady } from '../../config/database.js';
import { AuthSessionModel } from '../../models/AuthSession.js';
import { JsonArrayStore } from './auth.file-store.js';
import { assertAuthStoreAvailable } from './auth.repository.js';

/**
 * Persistence for rotating refresh-token sessions. MongoDB when connected,
 * JSON file in local development, 503 in production without MongoDB (see
 * assertAuthStoreAvailable). Only token hashes are stored.
 */

export interface StoredAuthSession {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAtISO: string;
  revokedAtISO: string | null;
  replacedById: string | null;
  userAgent: string | null;
  createdAtISO: string;
}

export interface NewAuthSession {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAtISO: string;
  userAgent?: string | null;
}

export interface SessionsRepository {
  readonly kind: 'mongo' | 'file';
  create(input: NewAuthSession): Promise<StoredAuthSession>;
  findByTokenHash(tokenHash: string): Promise<StoredAuthSession | null>;
  /**
   * Atomically revokes a still-active session (rotation claim). Returns false
   * if it was already revoked — i.e. the token was presented twice.
   */
  revokeIfActive(id: string, replacedById: string | null): Promise<boolean>;
  /** Revokes every session in a rotation family (reuse/theft response). */
  revokeFamily(familyId: string): Promise<void>;
  /** Revokes every session for a user (logout-all, password reset/change). */
  revokeAllForUser(userId: string): Promise<void>;
}

/* ------------------------------------------------------------------- mongo --- */

interface MongoDoc {
  _id: { toString(): string };
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  replacedById?: string | null;
  userAgent?: string | null;
  createdAt?: Date;
}

const fromMongo = (doc: MongoDoc): StoredAuthSession => ({
  id: doc._id.toString(),
  userId: doc.userId,
  familyId: doc.familyId,
  tokenHash: doc.tokenHash,
  expiresAtISO: doc.expiresAt.toISOString(),
  revokedAtISO: doc.revokedAt ? doc.revokedAt.toISOString() : null,
  replacedById: doc.replacedById ?? null,
  userAgent: doc.userAgent ?? null,
  createdAtISO: (doc.createdAt ?? new Date()).toISOString(),
});

class MongoSessionsRepository implements SessionsRepository {
  public readonly kind = 'mongo' as const;

  public async create(input: NewAuthSession): Promise<StoredAuthSession> {
    const doc = await AuthSessionModel.create({
      userId: input.userId,
      familyId: input.familyId,
      tokenHash: input.tokenHash,
      expiresAt: new Date(input.expiresAtISO),
      revokedAt: null,
      replacedById: null,
      userAgent: input.userAgent ?? null,
    });
    return fromMongo(doc.toObject() as unknown as MongoDoc);
  }

  public async findByTokenHash(tokenHash: string): Promise<StoredAuthSession | null> {
    const doc = await AuthSessionModel.findOne({ tokenHash }).lean<MongoDoc>();
    return doc ? fromMongo(doc) : null;
  }

  public async revokeIfActive(id: string, replacedById: string | null): Promise<boolean> {
    if (!/^[a-f\d]{24}$/i.test(id)) return false;
    const doc = await AuthSessionModel.findOneAndUpdate(
      { _id: id, revokedAt: null },
      { $set: { revokedAt: new Date(), replacedById } },
      { new: true },
    ).lean<MongoDoc>();
    return doc !== null;
  }

  public async revokeFamily(familyId: string): Promise<void> {
    await AuthSessionModel.updateMany(
      { familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  public async revokeAllForUser(userId: string): Promise<void> {
    await AuthSessionModel.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
}

/* -------------------------------------------------------------------- file --- */

class FileSessionsRepository implements SessionsRepository {
  public readonly kind = 'file' as const;
  private readonly store = new JsonArrayStore<StoredAuthSession>(env.AUTH_SESSION_FILE_STORE_PATH, 'auth sessions');

  public create(input: NewAuthSession): Promise<StoredAuthSession> {
    return this.store.mutate((sessions) => {
      const session: StoredAuthSession = {
        id: randomUUID(),
        userId: input.userId,
        familyId: input.familyId,
        tokenHash: input.tokenHash,
        expiresAtISO: input.expiresAtISO,
        revokedAtISO: null,
        replacedById: null,
        userAgent: input.userAgent ?? null,
        createdAtISO: new Date().toISOString(),
      };
      sessions.push(session);
      return { ...session };
    });
  }

  public async findByTokenHash(tokenHash: string): Promise<StoredAuthSession | null> {
    const session = (await this.store.read()).find((row) => row.tokenHash === tokenHash);
    return session ? { ...session } : null;
  }

  public revokeIfActive(id: string, replacedById: string | null): Promise<boolean> {
    return this.store.mutate((sessions) => {
      const session = sessions.find((row) => row.id === id);
      if (!session || session.revokedAtISO !== null) return false;
      session.revokedAtISO = new Date().toISOString();
      session.replacedById = replacedById;
      return true;
    });
  }

  public revokeFamily(familyId: string): Promise<void> {
    return this.store.mutate((sessions) => {
      const now = new Date().toISOString();
      for (const session of sessions) {
        if (session.familyId === familyId && session.revokedAtISO === null) session.revokedAtISO = now;
      }
    });
  }

  public revokeAllForUser(userId: string): Promise<void> {
    return this.store.mutate((sessions) => {
      const now = new Date().toISOString();
      for (const session of sessions) {
        if (session.userId === userId && session.revokedAtISO === null) session.revokedAtISO = now;
      }
    });
  }
}

const mongoRepo = new MongoSessionsRepository();
const fileRepo = new FileSessionsRepository();
export const getSessionsRepository = (): SessionsRepository => {
  assertAuthStoreAvailable();
  return isDatabaseReady() ? mongoRepo : fileRepo;
};
