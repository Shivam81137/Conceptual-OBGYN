import { describe, expect, it } from 'vitest';
import type { TrackContentDoc } from '../../client/src/types/content';
import { ContentStoreConflictError, emptyTrackDoc, type ContentStore } from '../../content-api/content-core';
import {
  createContentHandler,
  type ContentRequestLike,
  type ContentResponseLike,
} from '../../content-api/content';

class FakeStore implements ContentStore {
  doc: TrackContentDoc = emptyTrackDoc();
  etag: string | null = null;
  private counter = 0;

  async read(): Promise<{ doc: TrackContentDoc; etag: string | null }> {
    return { doc: structuredClone(this.doc), etag: this.etag };
  }

  async write(_track: unknown, doc: TrackContentDoc, etag: string | null): Promise<void> {
    if (etag !== this.etag) throw new ContentStoreConflictError();
    this.doc = structuredClone(doc);
    this.counter += 1;
    this.etag = `etag-${this.counter}`;
  }
}

class FakeResponse implements ContentResponseLike {
  statusCode = 200;
  readonly headers: Record<string, string | number> = {};
  body = '';

  setHeader(name: string, value: string | number): void {
    this.headers[name.toLowerCase()] = value;
  }

  end(chunk?: string): void {
    this.body = chunk ?? '';
  }

  get json(): Record<string, unknown> {
    return JSON.parse(this.body) as Record<string, unknown>;
  }
}

const makeHandler = (store = new FakeStore()) =>
  createContentHandler({
    store,
    now: () => 1_000,
    requestId: () => 'req-test',
    rateLimit: { limit: 5, windowMs: 60_000 },
  });

const request = (overrides: Partial<ContentRequestLike> = {}): ContentRequestLike => ({
  method: 'GET',
  query: { track: 'NEET_PG' },
  headers: { host: 'conceptual-obgyn.vercel.app', 'x-forwarded-for': '203.0.113.5' },
  ...overrides,
});

const saveRequest = (baseVersion: number, override: Record<string, unknown> = { title: 'Edited' }) =>
  request({
    method: 'POST',
    body: { track: 'NEET_PG', moduleId: 'm1', baseVersion, override },
  });

const run = async (handler: ReturnType<typeof makeHandler>, req: ContentRequestLike) => {
  const res = new FakeResponse();
  await handler(req, res);
  return res;
};

describe('content function handler', () => {
  it('serves the override index with no-store and a request id', async () => {
    const res = await run(makeHandler(), request());

    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json).toMatchObject({
      success: true,
      requestId: 'req-test',
      data: { track: 'NEET_PG', version: 0, modules: {} },
    });
  });

  it('serves one module override', async () => {
    const store = new FakeStore();
    const handler = makeHandler(store);
    await run(handler, saveRequest(0));

    const res = await run(
      handler,
      request({ query: { track: 'NEET_PG', module: 'm1' } }),
    );

    expect(res.statusCode).toBe(200);
    expect(res.json).toMatchObject({
      success: true,
      data: { moduleId: 'm1', version: 1, override: { title: 'Edited' } },
    });
  });

  it('saves a module override', async () => {
    const res = await run(makeHandler(), saveRequest(0));

    expect(res.statusCode).toBe(200);
    expect(res.json).toMatchObject({
      success: true,
      data: { moduleId: 'm1', version: 1 },
    });
  });

  it('answers a stale save with 409 and the current version', async () => {
    const handler = makeHandler();
    await run(handler, saveRequest(0));
    const res = await run(handler, saveRequest(0));

    expect(res.statusCode).toBe(409);
    expect(res.json).toMatchObject({
      success: false,
      error: {
        code: 'CONTENT_VERSION_CONFLICT',
        details: { version: 1 },
      },
    });
  });

  it('rejects an invalid override with 422', async () => {
    const res = await run(makeHandler(), saveRequest(0, { notes: { s1: { heading: 'x'.repeat(201) } } }));

    expect(res.statusCode).toBe(422);
    expect(res.json).toMatchObject({ success: false, error: { code: 'CONTENT_VALIDATION_FAILED' } });
  });

  it('reverts a module override with DELETE', async () => {
    const handler = makeHandler();
    await run(handler, saveRequest(0));

    const res = await run(
      handler,
      request({ method: 'DELETE', query: { track: 'NEET_PG', module: 'm1' } }),
    );
    expect(res.statusCode).toBe(200);

    const read = await run(handler, request({ query: { track: 'NEET_PG', module: 'm1' } }));
    expect(read.json).toMatchObject({ data: { override: null } });
  });

  it('accepts the track from the body when the query omits it', async () => {
    const res = await run(
      makeHandler(),
      request({
        method: 'POST',
        query: {},
        body: { track: 'NEET_PG', moduleId: 'm1', baseVersion: 0, override: { title: 'From body' } },
      }),
    );

    expect(res.statusCode).toBe(200);
    expect(res.json).toMatchObject({ success: true, data: { moduleId: 'm1', version: 1 } });
  });

  it('rejects a cross-origin write', async () => {
    const res = await run(
      makeHandler(),
      request({
        method: 'POST',
        headers: { host: 'conceptual-obgyn.vercel.app', origin: 'https://evil.example' },
        body: { track: 'NEET_PG', moduleId: 'm1', baseVersion: 0, override: {} },
      }),
    );

    expect(res.statusCode).toBe(403);
    expect(res.json).toMatchObject({ error: { code: 'FORBIDDEN_ORIGIN' } });
  });

  it('accepts a same-origin write', async () => {
    const res = await run(
      makeHandler(),
      request({
        method: 'POST',
        headers: { host: 'conceptual-obgyn.vercel.app', origin: 'https://conceptual-obgyn.vercel.app' },
        body: { track: 'NEET_PG', moduleId: 'm1', baseVersion: 0, override: {} },
      }),
    );

    expect(res.statusCode).toBe(200);
  });

  it('rejects an unknown track and an unsupported method', async () => {
    const badTrack = await run(makeHandler(), request({ query: { track: 'NEET_UG2' } }));
    expect(badTrack.statusCode).toBe(400);
    expect(badTrack.json).toMatchObject({ error: { code: 'INVALID_TRACK' } });

    const badMethod = await run(makeHandler(), request({ method: 'PUT' }));
    expect(badMethod.statusCode).toBe(405);
    expect(badMethod.headers.allow).toBe('GET, POST, DELETE');
  });

  it('requires a module id to save or revert', async () => {
    const res = await run(
      makeHandler(),
      request({ method: 'DELETE', query: { track: 'NEET_PG' } }),
    );
    expect(res.statusCode).toBe(400);
    expect(res.json).toMatchObject({ error: { code: 'MODULE_REQUIRED' } });
  });

  it('rejects an oversized body and rate-limits writes', async () => {
    const handler = makeHandler();

    const big = await run(
      handler,
      request({ method: 'POST', headers: { host: 'x', 'content-length': '700001' }, body: {} }),
    );
    expect(big.statusCode).toBe(413);
    expect(big.json).toMatchObject({ error: { code: 'PAYLOAD_TOO_LARGE' } });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await run(handler, saveRequest(attempt));
      expect(res.statusCode).toBe(200);
    }

    const limited = await run(handler, saveRequest(5));
    expect(limited.statusCode).toBe(429);
    expect(limited.json).toMatchObject({ error: { code: 'RATE_LIMITED' } });
  });
});
