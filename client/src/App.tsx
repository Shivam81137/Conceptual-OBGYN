import { Suspense, lazy, useEffect, useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuroraGlassCanvas } from '@/components/canvas/AuroraGlassCanvas';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { QuickRecallModal } from '@/components/ui/QuickRecallModal';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { HistoryDialog } from '@/components/auth/HistoryDialog';
import { createQueryClient } from '@/lib/queryClient';
import { replaceNavigate, usePathname } from '@/lib/router';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/store/useAuthStore';
import { useHistorySync } from '@/hooks/useHistorySync';
import type { TrackId } from '@/types/tracks';

/*
 * Route-level code splitting: the landing surface (AI studio, atlas,
 * markdown) and the studio workspace (notes, flashcards, editor) are
 * separate chunks, so opening /track/pg no longer downloads and parses the
 * landing page first — and vice versa.
 */
const LandingPage = lazy(() =>
  import('@/components/landing/LandingPage').then((module) => ({ default: module.LandingPage })),
);
const TrackModuleDirectoryPage = lazy(() =>
  import('@/components/studio/TrackModuleDirectoryPage').then((module) => ({
    default: module.TrackModuleDirectoryPage,
  })),
);

const ROUTES: Record<string, { trackId: TrackId; title: string }> = {
  '/track/ug': { trackId: 'NEET_UG', title: 'UG Revision Studio — Conceptual OBGYN' },
  '/track/pg': { trackId: 'NEET_PG', title: 'PG Clinical Vault — Conceptual OBGYN' },
};

/** Step-3 bookmarks are rewritten to the Step-4 workspace paths. */
const LEGACY_ROUTES: Record<string, string> = {
  '/ug': '/track/ug',
  '/pg': '/track/pg',
};

/** Quiet placeholder while a route chunk loads — no layout-shifting spinner. */
function RouteFallback(): JSX.Element {
  return (
    <main
      className="relative mx-auto flex min-h-dvh max-w-6xl items-start px-5 pt-24"
      aria-busy="true"
      aria-label="Loading workspace"
    >
      <div className="w-full max-w-xl space-y-3" aria-hidden="true">
        <div className="skeleton h-3 w-28 rounded-full" />
        <div className="skeleton h-9 w-3/4 rounded-xl" />
        <div className="skeleton h-4 w-1/2 rounded-full" />
      </div>
    </main>
  );
}

/**
 * App shell: aurora canvas → error boundary → query provider → route.
 * The living background lives outside the boundary so the quiet environment
 * survives a component failure; the ⌘K palette mounts once for every route.
 */
export default function App(): JSX.Element {
  const [queryClient] = useState(createQueryClient);
  const pathname = usePathname();
  useTheme();
  useHistorySync();

  /* Restore the session from the refresh cookie and handle auth email/Google
     link params once on startup. */
  useEffect(() => {
    void useAuthStore.getState().initialize();
  }, []);

  const legacyTarget = LEGACY_ROUTES[pathname];
  const route = ROUTES[pathname] ?? (legacyTarget ? ROUTES[legacyTarget] : undefined);

  useEffect(() => {
    if (legacyTarget) replaceNavigate(legacyTarget);
  }, [legacyTarget]);

  useEffect(() => {
    document.title = route ? route.title : 'Conceptual OBGYN — UG & PG Revision Workspace';
  }, [route]);

  return (
    <>
      <AuroraGlassCanvas />
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <Suspense fallback={<RouteFallback />}>
            {route ? (
              <TrackModuleDirectoryPage key={route.trackId} trackId={route.trackId} />
            ) : (
              <LandingPage />
            )}
          </Suspense>
          <QuickRecallModal />
          <AuthDialog />
          <HistoryDialog />
        </QueryClientProvider>
      </ErrorBoundary>
    </>
  );
}
