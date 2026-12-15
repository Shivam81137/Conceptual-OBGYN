import { useEffect } from 'react';

/**
 * Browser-level guard for unsaved clinical edits.
 *
 * A reload, tab close or external link cannot be intercepted with a custom
 * dialog, so the native `beforeunload` prompt is the only honest protection.
 * In-app navigation is guarded separately by the page, which can ask first.
 */
export function useUnsavedChangesGuard(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return undefined;

    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
}
