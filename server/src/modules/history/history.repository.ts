import mongoose from 'mongoose';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { env } from '../../config/env.js';
import { isDatabaseReady } from '../../config/database.js';
import { StudyEventModel, StudyStateModel } from '../../models/StudyHistory.js';
import { logger } from '../../utils/logger.js';
import { assertAuthStoreAvailable } from '../auth/auth.repository.js';
import { emptyStudyState, type StudyEvent, type StudyState } from './history.schema.js';

/**
 * Persistence for study history. MongoDB when connected, otherwise a JSON file
 * (local development only) — both behind one contract, mirroring the auth
 * module. Production without MongoDB answers 503 (AUTH_NOT_CONFIGURED /
 * DATABASE_UNAVAILABLE) instead of silently writing a student's history to
 * ephemeral local files.
 */

/**
 * Dedupe identity for a timeline event. MCQ/module/pearl events happen once
 * per item, so a retried or concurrent sync must not duplicate them (their
 * timestamps differ per attempt); card ratings repeat legitimately, so they
 * dedupe on the exact review instant.
 */
export const studyEventKey = (event: StudyEvent): string =>
  event.type === 'card_rated'
    ? `${event.type}:${event.itemId ?? ''}:${event.atISO}`
    : `${event.type}:${event.moduleId ?? ''}:${event.itemId ?? ''}`;

const dedupeBatch = (events: StudyEvent[], known: ReadonlySet<string>): StudyEvent[] => {
  const seen = new Set(known);
  return events.filter((event) => {
    const key = studyEventKey(event);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export interface HistoryRepository {
  readonly kind: 'mongo' | 'file';
  getState(userId: string): Promise<StudyState>;
  saveState(userId: string, state: StudyState): Promise<void>;
  appendEvents(userId: string, events: StudyEvent[]): Promise<void>;
  /** Newest first. */
  recentEvents(userId: string, limit: number): Promise<StudyEvent[]>;
  /** Distinct activity days (UTC `YYYY-MM-DD`), newest first, for streak maths. */
  activityDays(userId: string): Promise<string[]>;
}

/* ------------------------------------------------------------------- mongo --- */

const isObjectId = (id: string): boolean => /^[a-f\d]{24}$/i.test(id);

class MongoHistoryRepository implements HistoryRepository {
  public readonly kind = 'mongo' as const;

  public async getState(userId: string): Promise<StudyState> {
    if (!isObjectId(userId)) return emptyStudyState();
    const doc = await StudyStateModel.findOne({ user: userId }).lean();
    if (!doc) return emptyStudyState();
    return {
      cardRatings: (doc.cardRatings ?? {}) as StudyState['cardRatings'],
      mcqAnswers: (doc.mcqAnswers ?? {}) as StudyState['mcqAnswers'],
      mcqCorrect: (doc.mcqCorrect ?? {}) as StudyState['mcqCorrect'],
      openedModules: (doc.openedModules ?? {}) as StudyState['openedModules'],
      lastModuleByTrack: (doc.lastModuleByTrack ?? {}) as StudyState['lastModuleByTrack'],
      savedPearls: (doc.savedPearls ?? []) as StudyState['savedPearls'],
    };
  }

  public async saveState(userId: string, state: StudyState): Promise<void> {
    await StudyStateModel.updateOne({ user: userId }, { $set: state, $setOnInsert: { user: userId } }, { upsert: true });
  }

  public async appendEvents(userId: string, events: StudyEvent[]): Promise<void> {
    if (events.length === 0) return;
    /* Drop events this user already has (retried/concurrent syncs). */
    const existing = await StudyEventModel.find({
      user: userId,
      $or: events.map((event) =>
        event.type === 'card_rated'
          ? { type: event.type, itemId: event.itemId, at: new Date(event.atISO) }
          : { type: event.type, moduleId: event.moduleId, itemId: event.itemId },
      ),
    })
      .select('type moduleId itemId at')
      .lean();
    const known = new Set(
      existing.map((doc) =>
        studyEventKey({
          type: doc.type,
          moduleId: doc.moduleId ?? null,
          itemId: doc.itemId ?? null,
          detail: null,
          atISO: doc.at.toISOString(),
        }),
      ),
    );
    const fresh = dedupeBatch(events, known);
    if (fresh.length === 0) return;
    await StudyEventModel.insertMany(
      fresh.map((event) => ({
        user: userId,
        type: event.type,
        moduleId: event.moduleId,
        itemId: event.itemId,
        detail: event.detail,
        at: new Date(event.atISO),
      })),
    );
  }

  public async recentEvents(userId: string, limit: number): Promise<StudyEvent[]> {
    if (!isObjectId(userId)) return [];
    const docs = await StudyEventModel.find({ user: userId }).sort({ at: -1 }).limit(limit).lean();
    return docs.map((doc) => ({
      type: doc.type,
      moduleId: doc.moduleId ?? null,
      itemId: doc.itemId ?? null,
      detail: doc.detail ?? null,
      atISO: doc.at.toISOString(),
    }));
  }

  public async activityDays(userId: string): Promise<string[]> {
    if (!isObjectId(userId)) return [];
    const rows = await StudyEventModel.aggregate<{ _id: string }>([
      { $match: { user: new mongoose.Types.ObjectId(userId) } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$at', timezone: 'UTC' } } } },
      { $sort: { _id: -1 } },
      { $limit: 400 },
    ]);
    return rows.map((row) => row._id);
  }
}

/* -------------------------------------------------------------------- file --- */

interface FileShape {
  users: Record<string, { state: StudyState; events: StudyEvent[] }>;
}

const MAX_FILE_EVENTS = 1000;

class FileHistoryRepository implements HistoryRepository {
  public readonly kind = 'file' as const;
  private readonly path = resolve(process.cwd(), env.HISTORY_FILE_STORE_PATH);
  private cache: FileShape | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  private async load(): Promise<FileShape> {
    if (this.cache) return this.cache;
    try {
      this.cache = JSON.parse(await readFile(this.path, 'utf8')) as FileShape;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') logger.warn('history file store unreadable — starting empty');
      this.cache = { users: {} };
    }
    return this.cache;
  }

  /** Serialised, atomic write (tmp file + rename). */
  private write(mutate: (data: FileShape) => void): Promise<void> {
    const run = async (): Promise<void> => {
      const data = await this.load();
      mutate(data);
      await mkdir(dirname(this.path), { recursive: true });
      const tmp = `${this.path}.tmp`;
      await writeFile(tmp, JSON.stringify(data), 'utf8');
      await rename(tmp, this.path);
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  public async getState(userId: string): Promise<StudyState> {
    const state = (await this.load()).users[userId]?.state;
    if (!state) return emptyStudyState();
    /* Normalise legacy rows written before newer fields existed. */
    return { ...emptyStudyState(), ...state, mcqCorrect: state.mcqCorrect ?? {} };
  }

  public saveState(userId: string, state: StudyState): Promise<void> {
    return this.write((data) => {
      const entry = data.users[userId] ?? { state, events: [] };
      entry.state = state;
      data.users[userId] = entry;
    });
  }

  public appendEvents(userId: string, events: StudyEvent[]): Promise<void> {
    if (events.length === 0) return Promise.resolve();
    return this.write((data) => {
      const entry = data.users[userId] ?? { state: emptyStudyState(), events: [] };
      const fresh = dedupeBatch(events, new Set(entry.events.map(studyEventKey)));
      entry.events = [...entry.events, ...fresh].slice(-MAX_FILE_EVENTS);
      data.users[userId] = entry;
    });
  }

  public async recentEvents(userId: string, limit: number): Promise<StudyEvent[]> {
    const events = (await this.load()).users[userId]?.events ?? [];
    return [...events].sort((a, b) => b.atISO.localeCompare(a.atISO)).slice(0, limit);
  }

  public async activityDays(userId: string): Promise<string[]> {
    const events = (await this.load()).users[userId]?.events ?? [];
    return [...new Set(events.map((event) => event.atISO.slice(0, 10)))].sort().reverse();
  }
}

const mongoRepo = new MongoHistoryRepository();
const fileRepo = new FileHistoryRepository();
export const getHistoryRepository = (): HistoryRepository => {
  assertAuthStoreAvailable();
  return isDatabaseReady() ? mongoRepo : fileRepo;
};
