import { createContext, useContext, type ReactNode } from 'react';
import type { EditPath } from '@/store/useContentEditStore';
import type { ModuleOverride } from '@/types/content';

/**
 * Editor context for one open module.
 *
 * `null` means the reader view; every editor component falls back to its
 * curated text when the context is absent, so the same renderer tree serves
 * both modes without a global editing flag leaking into reading components.
 */

export interface EditorContextValue {
  draft: ModuleOverride;
  setAt: (path: EditPath, value: unknown) => void;
}

const EditorContext = createContext<EditorContextValue | null>(null);

export function EditorProvider({
  value,
  children,
}: {
  value: EditorContextValue | null;
  children: ReactNode;
}): JSX.Element {
  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor(): EditorContextValue | null {
  return useContext(EditorContext);
}
