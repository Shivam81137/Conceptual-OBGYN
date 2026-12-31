import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { logger } from '../../utils/logger.js';

/**
 * Tiny JSON-array file store shared by the auth repositories' local-dev
 * fallbacks (users, sessions, action tokens). Writes are serialised through a
 * queue and persisted atomically (tmp file + rename); a mutation that throws
 * leaves both the file and the in-memory cache untouched, which is what makes
 * the file implementations' claim/consume operations atomic enough for dev.
 * Production never uses this: the repository getters throw 503 instead when
 * MongoDB is not connected (see auth.repository.ts).
 */
export class JsonArrayStore<T> {
  private readonly path: string;
  private cache: T[] | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  public constructor(
    relativePath: string,
    private readonly label: string,
    /** Normalises rows read from disk (e.g. legacy records missing fields). */
    private readonly normalize: (row: T) => T = (row) => row,
  ) {
    this.path = resolve(process.cwd(), relativePath);
  }

  public async load(): Promise<T[]> {
    if (this.cache) return this.cache;
    try {
      const parsed = JSON.parse(await readFile(this.path, 'utf8')) as T[];
      this.cache = Array.isArray(parsed) ? parsed.map((row) => this.normalize(row)) : [];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        logger.warn(`${this.label} file store unreadable — starting empty`, { path: this.path });
      }
      this.cache = [];
    }
    return this.cache;
  }

  /** Read-only view. Callers must not mutate the returned rows. */
  public async read(): Promise<readonly T[]> {
    return this.load();
  }

  /**
   * Serialised read-modify-write. `mutate` receives a deep copy; only if it
   * returns normally is the copy persisted and cached.
   */
  public mutate<R>(mutate: (rows: T[]) => R): Promise<R> {
    const run = async (): Promise<R> => {
      const rows = structuredClone(await this.load());
      const result = mutate(rows);
      await mkdir(dirname(this.path), { recursive: true });
      const tmp = `${this.path}.tmp`;
      await writeFile(tmp, JSON.stringify(rows, null, 2), 'utf8');
      await rename(tmp, this.path);
      this.cache = rows;
      return result;
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }
}
