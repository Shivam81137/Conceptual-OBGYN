import { useEffect, useState } from 'react';

/**
 * Minimal history router — the hub plus the two Studio destinations.
 * Kept dependency-free on purpose: `/` is the spatial landing and
 * `/track/ug` + `/track/pg` are the Revision Studio workspaces.
 */

/** `pushState` never emits `popstate` natively, so we re-announce it ourselves. */
const announce = (): void => {
  window.dispatchEvent(new PopStateEvent('popstate'));
};

export function navigate(to: string): void {
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (current === to) {
    /* Re-announce same-URL jumps so in-page targets (e.g. a searched section)
       can re-focus and scroll even when the path and query did not change. */
    announce();
    return;
  }
  window.history.pushState(null, '', to);
  announce();
  window.scrollTo({ top: 0 });
}

/** Legacy `/ug` + `/pg` bookmarks are rewritten to `/track/*` without a history entry. */
export function replaceNavigate(to: string): void {
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (current === to) return;
  window.history.replaceState(null, '', to);
  announce();
  window.scrollTo({ top: 0 });
}

export function usePathname(): string {
  const [path, setPath] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const sync = (): void => setPath(window.location.pathname);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return path;
}

export interface AppLocation {
  pathname: string;
  search: string;
  hash: string;
  /** Increments on every navigation announcement, even for identical URLs. */
  nonce: number;
}

/** Reactive location for pages that need query-string deep links (module/section/tab). */
export function useLocation(): AppLocation {
  const [location, setLocation] = useState<AppLocation>(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    nonce: 0,
  }));

  useEffect(() => {
    const sync = (): void => {
      setLocation((previous) => ({
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash,
        nonce: previous.nonce + 1,
      }));
    };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return location;
}

interface ClickLike {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
}

/**
 * Intercepts a plain left click so anchors keep their native semantics
 * (middle-click, cmd-click and "open in new tab" still behave like the web).
 */
export function interceptNavigation(event: ClickLike, to: string): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(to);
}
