import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { trackContentDocSchema, type TrackContentDoc } from '../src/types/content';
import type { TrackId } from '../src/types/tracks';
import { ContentStoreConflictError, type ContentStore } from '../../content-api/content-core';

/**
 * Dev-only file store. Mirrors the Blob adapter's contract so the whole editor
 * flow can be exercised with `vite dev` and no Vercel credentials.
 *
 * Writes are serialised per store instance and land atomically (temp file +
 * rename), which means a concurrent read always sees a complete document.
 */

const dirFor = (directory: string, track: TrackId): string => join(directory, 'content', `${track}.json`);

const etagOf = (text: string): string => createHash('sha1').update(text).digest('hex');

export function createFileContentStore(directory: string): ContentStore {
  let queue: Promise<unknown> = Promise.resolve();

  const serialise = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const readText = async (file: string): Promise<string | null> => {
    try {
      return await readFile(file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  };

  return {
    async read(track: TrackId): Promise<{ doc: TrackContentDoc; etag: string | null } | null> {
      const file = dirFor(directory, track);
      const text = await readText(file);
      if (text === null) return null;

      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error(`Local content file ${file} is not valid JSON.`);
      }
      const parsed = trackContentDocSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(`Local content file ${file} does not match the content contract.`);
      }
      return { doc: parsed.data, etag: etagOf(text) };
    },

    async write(track: TrackId, doc: TrackContentDoc, etag: string | null): Promise<void> {
      await serialise(async () => {
        const file = dirFor(directory, track);
        const current = await readText(file);
        if ((current === null ? null : etagOf(current)) !== etag) {
          throw new ContentStoreConflictError();
        }

        await mkdir(dirname(file), { recursive: true });
        const temp = `${file}.${randomUUID()}.tmp`;
        await writeFile(temp, JSON.stringify(doc), 'utf8');
        await rename(temp, file);
      });
    },
  };
}
