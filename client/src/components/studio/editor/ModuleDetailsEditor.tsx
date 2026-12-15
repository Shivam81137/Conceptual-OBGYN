import type { StudioModule } from '@/data/studio';
import { CONTENT_LIMITS } from '@/types/content';
import { useEditor } from './EditorContext';
import { EditableText } from './EditableField';

/**
 * Module-level fields: the header, the directory card and the overview all read
 * these values, so the panel sits above the tabs where the doctor can see the
 * header update live.
 */

function FieldLabel({ children }: { children: string }): JSX.Element {
  return (
    <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
      {children}
    </p>
  );
}

export interface ModuleDetailsEditorProps {
  module: StudioModule;
}

export function ModuleDetailsEditor({ module }: ModuleDetailsEditorProps): JSX.Element | null {
  const editor = useEditor();
  if (!editor) return null;

  const { draft, setAt } = editor;

  return (
    <section
      className="glass-card mt-4 rounded-2xl p-4 sm:p-5"
      aria-label="Module details"
    >
      <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
        Module details
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <FieldLabel>Title</FieldLabel>
          <EditableText
            label="Module title"
            value={draft.title ?? module.title}
            onChange={(value) => setAt(['title'], value)}
            maxLength={CONTENT_LIMITS.moduleTitle}
            className="text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white"
          />
        </div>

        <div className="space-y-1">
          <FieldLabel>Short title</FieldLabel>
          <EditableText
            label="Module short title"
            value={draft.shortTitle ?? module.shortTitle}
            onChange={(value) => setAt(['shortTitle'], value)}
            maxLength={CONTENT_LIMITS.shortTitle}
            className="text-[12.5px] font-medium text-slate-700 dark:text-slate-200"
          />
        </div>

        <div className="space-y-1">
          <FieldLabel>Weightage</FieldLabel>
          <EditableText
            label="Module weightage"
            value={draft.weightage ?? module.weightage}
            onChange={(value) => setAt(['weightage'], value)}
            maxLength={CONTENT_LIMITS.weightage}
            className="text-[12.5px] text-slate-600 dark:text-slate-300"
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <FieldLabel>Summary</FieldLabel>
          <EditableText
            label="Module summary"
            value={draft.summary ?? module.summary}
            onChange={(value) => setAt(['summary'], value)}
            multiline
            rows={3}
            maxLength={CONTENT_LIMITS.summary}
            className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300"
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <FieldLabel>Tagline</FieldLabel>
          <EditableText
            label="Module tagline"
            value={draft.tagline ?? module.tagline ?? ''}
            onChange={(value) => setAt(['tagline'], value)}
            multiline
            maxLength={CONTENT_LIMITS.tagline}
            className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300"
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <FieldLabel>Source tag</FieldLabel>
          <EditableText
            label="Module source tag"
            value={draft.sourceTag ?? module.sourceTag}
            onChange={(value) => setAt(['sourceTag'], value)}
            maxLength={CONTENT_LIMITS.sourceTag}
            className="text-[11px] text-slate-500 dark:text-slate-400"
          />
        </div>
      </div>
    </section>
  );
}
