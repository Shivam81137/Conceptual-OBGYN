import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/client';
import {
  fetchContentIndex,
  fetchModuleOverride,
  revertModuleOverride,
  saveModuleOverride,
} from './content';
import type { ContentIndex, ModuleOverrideResponse, SaveOverrideResult } from '@/types/content';

const index: ContentIndex = {
  track: 'NEET_PG',
  version: 2,
  updatedAtISO: '2026-12-14T09:00:00.000Z',
  modules: {},
};

const moduleResponse: ModuleOverrideResponse = {
  moduleId: 'pg-mod-20-hepatitis-b-pregnancy',
  version: 2,
  updatedAtISO: '2026-12-14T09:00:00.000Z',
  override: { tagline: 'Edited' },
};

const saveResult: SaveOverrideResult = {
  moduleId: 'pg-mod-20-hepatitis-b-pregnancy',
  version: 3,
  updatedAtISO: '2026-12-14T09:05:00.000Z',
};

const envelope = (data: unknown) => ({ success: true, requestId: 'req-1', data });

const jsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(),
    json: async () => body,
  }) as unknown as Response;

const fetchMock = vi.fn();

const installFetch = (body: unknown, status = 200): void => {
  fetchMock.mockResolvedValue(jsonResponse(body, status));
  vi.stubGlobal('fetch', fetchMock);
};

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('fetchContentIndex', () => {
  it('calls the same-origin endpoint with no-store caching', async () => {
    installFetch(envelope(index));
    await expect(fetchContentIndex('NEET_PG')).resolves.toEqual(index);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/content?track=NEET_PG');
    expect(url.startsWith('/')).toBe(true);
    expect(init.cache).toBe('no-store');
    expect(init.credentials).toBe('omit');
  });

  it('rejects an envelope without a requestId', async () => {
    installFetch({ success: true, data: index });
    await expect(fetchContentIndex('NEET_PG')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'SCHEMA_MISMATCH',
    });
  });
});

describe('fetchModuleOverride', () => {
  it('returns one module override', async () => {
    installFetch(envelope(moduleResponse));
    await expect(fetchModuleOverride('NEET_PG', moduleResponse.moduleId)).resolves.toEqual(moduleResponse);
    expect(fetchMock.mock.calls[0][0]).toBe(
      '/api/content?track=NEET_PG&module=pg-mod-20-hepatitis-b-pregnancy',
    );
  });
});

describe('saveModuleOverride', () => {
  it('POSTs the request as JSON', async () => {
    installFetch(envelope(saveResult));
    const request = {
      track: 'NEET_PG' as const,
      moduleId: moduleResponse.moduleId,
      baseVersion: 2,
      override: { tagline: 'Edited' },
    };

    await expect(saveModuleOverride(request)).resolves.toEqual(saveResult);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/content');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(init.body).toBe(JSON.stringify(request));
  });

  it('surfaces a version conflict as a 409 ApiError', async () => {
    installFetch(
      {
        success: false,
        requestId: 'req-2',
        error: { code: 'CONTENT_VERSION_CONFLICT', message: 'This module changed elsewhere.' },
      },
      409,
    );

    const failure = saveModuleOverride({
      track: 'NEET_PG',
      moduleId: moduleResponse.moduleId,
      baseVersion: 2,
      override: {},
    });

    await expect(failure).rejects.toBeInstanceOf(ApiError);
    await expect(failure).rejects.toMatchObject({
      status: 409,
      code: 'CONTENT_VERSION_CONFLICT',
      message: 'This module changed elsewhere.',
    });
  });
});

describe('revertModuleOverride', () => {
  it('DELETE request targets the module and returns the new version', async () => {
    installFetch(envelope(saveResult));
    await expect(
      revertModuleOverride('NEET_PG', moduleResponse.moduleId, 7),
    ).resolves.toEqual(saveResult);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/content?track=NEET_PG&module=pg-mod-20-hepatitis-b-pregnancy&baseVersion=7');
    expect(init.method).toBe('DELETE');
  });
});
