import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchContentIndex, fetchModuleOverride } from '@/api/content';
import { readIndexCache, readModuleCache, writeIndexCache, writeModuleCache } from '@/lib/contentCache';
import type { ContentIndex, ModuleOverride } from '@/types/content';
import type { TrackId } from '@/types/tracks';

/**
 * Saved-content hooks.
 *
 * The localStorage cache is `initialData`, so a reload paints the last known
 * overrides before the network answers. Every successful payload is written
 * back, which keeps a doctor's edits visible when the deployment is offline.
 */

export const contentIndexKey = (track: TrackId) =>
  ['content', 'index', track] as const;

export const contentModuleKey = (track: TrackId, moduleId: string) =>
  ['content', 'module', track, moduleId] as const;

export interface ContentIndexResult {
  index: ContentIndex | null;
  isFetching: boolean;
}

export function useContentIndex(track: TrackId): ContentIndexResult {
  const query = useQuery({
    queryKey: contentIndexKey(track),
    queryFn: ({ signal }) => fetchContentIndex(track, signal),
    initialData: () => readIndexCache(track) ?? undefined,
    initialDataUpdatedAt: 0,
    staleTime: 15_000,
    retry: 1,
  });

  useEffect(() => {
    if (query.data) writeIndexCache(track, query.data);
  }, [track, query.data]);

  return { index: query.data ?? null, isFetching: query.isFetching };
}

export interface ContentModuleResult {
  override: ModuleOverride | null;
  version: number;
  updatedAtISO: string | null;
  isFetching: boolean;
}

const EMPTY_MODULE: ContentModuleResult = {
  override: null,
  version: 0,
  updatedAtISO: null,
  isFetching: false,
};

export function useContentModule(track: TrackId, moduleId: string | null): ContentModuleResult {
  const query = useQuery({
    queryKey: moduleId ? contentModuleKey(track, moduleId) : ['content', 'module', track, null],
    queryFn: ({ signal }) => fetchModuleOverride(track, moduleId as string, signal),
    enabled: moduleId !== null,
    initialData: () => (moduleId ? (readModuleCache(track, moduleId) ?? undefined) : undefined),
    initialDataUpdatedAt: 0,
    staleTime: 15_000,
    retry: 1,
  });

  useEffect(() => {
    if (query.data) writeModuleCache(track, query.data.moduleId, query.data);
  }, [track, query.data]);

  if (!moduleId || !query.data) {
    return { ...EMPTY_MODULE, isFetching: moduleId !== null && query.isFetching };
  }

  return {
    override: query.data.override,
    version: query.data.version,
    updatedAtISO: query.data.updatedAtISO,
    isFetching: query.isFetching,
  };
}
