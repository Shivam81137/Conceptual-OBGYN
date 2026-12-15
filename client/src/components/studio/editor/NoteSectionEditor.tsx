import { Sparkles, Terminal } from 'lucide-react';
import { ClinicalDiagram } from '@/components/studio/ClinicalDiagram';
import type { StudioNoteSection, StudioTrackTheme } from '@/data/studio';
import { CONTENT_LIMITS } from '@/types/content';
import { cn } from '@/lib/utils';
import { useEditor } from './EditorContext';
import { EditableText } from './EditableField';

/**
 * In-place editor for one concept-note section.
 *
 * Every field falls back to the curated section, and every array edit writes a
 * complete replacement array (never a sparse one), so the saved override has
 * exactly the shape the server validates.
 */

function FieldLabel({ children }: { children: string }): JSX.Element {
  return (
    <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
      {children}
    </p>
  );
}

type StringArrayField = 'bullets' | 'flow' | 'pearls';

export interface NoteSectionEditorProps {
  section: StudioNoteSection;
  index: number;
  theme: StudioTrackTheme;
  domId: string;
}

export function NoteSectionEditor({
  section,
  index,
  theme,
  domId,
}: NoteSectionEditorProps): JSX.Element | null {
  const editor = useEditor();
  if (!editor) return null;

  const { draft, setAt } = editor;
  const override = draft.notes?.[section.id] ?? {};

  const setField = (field: 'heading' | 'intro', value: string): void => {
    setAt(['notes', section.id, field], value);
  };

  const updateStringArray = (field: StringArrayField, list: readonly string[], at: number, value: string): void => {
    const next = list.map((item, itemIndex) => (itemIndex === at ? value : item));
    setAt(['notes', section.id, field], next);
  };

  const table = override.table ?? section.table;
  const traps = override.traps ?? section.traps;
  const code = override.code ?? section.code;
  const singleTrap = override.trap ?? section.trap;

  const updateTable = (next: { head: string[]; rows: string[][] }): void => {
    setAt(['notes', section.id, 'table'], next);
  };

  const updateHeadCell = (column: number, value: string, head: readonly string[], rows: readonly (readonly string[])[]): void => {
    updateTable({
      head: head.map((cell, cellIndex) => (cellIndex === column ? value : cell)),
      rows: rows.map((row) => [...row]),
    });
  };

  const updateBodyCell = (
    rowIndex: number,
    column: number,
    value: string,
    head: readonly string[],
    rows: readonly (readonly string[])[],
  ): void => {
    updateTable({
      head: [...head],
      rows: rows.map((row, currentRow) =>
        currentRow === rowIndex ? row.map((cell, cellIndex) => (cellIndex === column ? value : cell)) : [...row],
      ),
    });
  };

  return (
    <section
      id={domId}
      className="scroll-mt-36 border-t border-slate-900/[0.06] pt-4 first:border-t-0 first:pt-0 dark:border-white/[0.06]"
      aria-label={`Editing section ${index + 1}: ${section.heading}`}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            'grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[9.5px] font-bold text-white shadow-sm',
            theme.gradient,
          )}
          aria-hidden="true"
        >
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <EditableText
            label={`Heading for section ${index + 1}`}
            value={override.heading ?? section.heading}
            onChange={(value) => setField('heading', value)}
            maxLength={CONTENT_LIMITS.heading}
            className="text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white"
          />
        </div>
      </div>

      {section.intro !== undefined || override.intro !== undefined ? (
        <div className="mt-2 space-y-1">
          <FieldLabel>Intro</FieldLabel>
          <EditableText
            label={`Intro for section ${index + 1}`}
            value={override.intro ?? section.intro ?? ''}
            onChange={(value) => setField('intro', value)}
            multiline
            maxLength={CONTENT_LIMITS.intro}
            className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300"
          />
        </div>
      ) : null}

      {section.flow ? (
        <div className="mt-3 space-y-1.5">
          <FieldLabel>Flow steps</FieldLabel>
          <ol className="space-y-1.5">
            {(override.flow ?? section.flow).map((step, stepIndex) => (
              <li key={stepIndex} className="flex items-start gap-2.5">
                <span
                  className={cn(
                    'relative z-10 mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[9px] font-bold text-white shadow-sm',
                    theme.gradient,
                  )}
                  aria-hidden="true"
                >
                  {stepIndex + 1}
                </span>
                <EditableText
                  label={`Flow step ${stepIndex + 1}`}
                  value={step}
                  onChange={(value) => updateStringArray('flow', override.flow ?? section.flow ?? [], stepIndex, value)}
                  multiline
                  maxLength={CONTENT_LIMITS.bullet}
                  className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300"
                />
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {section.diagram
        ? section.diagram.map((diagram) => <ClinicalDiagram key={diagram.kind} diagram={diagram} />)
        : null}

      {section.bullets ? (
        <div className="mt-3 space-y-1.5">
          <FieldLabel>Bullets</FieldLabel>
          <ul className="space-y-1.5">
            {(override.bullets ?? section.bullets).map((bullet, bulletIndex) => (
              <li key={bulletIndex} className="flex items-start gap-2">
                <span className={cn('mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full', theme.dot)} aria-hidden="true" />
                <EditableText
                  label={`Bullet ${bulletIndex + 1}`}
                  value={bullet}
                  onChange={(value) =>
                    updateStringArray('bullets', override.bullets ?? section.bullets ?? [], bulletIndex, value)
                  }
                  multiline
                  maxLength={CONTENT_LIMITS.bullet}
                  className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300"
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {table ? (
        <div className="mt-3 space-y-1">
          <FieldLabel>Table</FieldLabel>
          <div className="overflow-x-auto rounded-2xl border border-slate-900/[0.07] bg-white/45 dark:border-white/[0.08] dark:bg-white/[0.03]">
            <table className="w-full min-w-[440px] border-collapse text-left">
              <thead>
                <tr className="bg-slate-900/[0.035] dark:bg-white/[0.05]">
                  {table.head.map((cell, column) => (
                    <th key={column} scope="col" className="px-2 py-1.5">
                      <EditableText
                        label={`Table column ${column + 1} header`}
                        value={cell}
                        onChange={(value) => updateHeadCell(column, value, table.head, table.rows)}
                        maxLength={CONTENT_LIMITS.tableCell}
                        className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400"
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="border-t border-slate-900/[0.05] dark:border-white/[0.05]">
                    {row.map((cell, column) => (
                      <td key={column} className="px-2 py-1.5 align-top">
                        <EditableText
                          label={`Table row ${rowIndex + 1}, column ${column + 1}`}
                          value={cell}
                          onChange={(value) => updateBodyCell(rowIndex, column, value, table.head, table.rows)}
                          multiline
                          maxLength={CONTENT_LIMITS.tableCell}
                          className={cn(
                            'text-[12px] leading-relaxed',
                            column === 0
                              ? 'font-semibold text-slate-800 dark:text-slate-100'
                              : 'text-slate-600 dark:text-slate-300',
                          )}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {code ? (
        <div className="mt-3 space-y-1">
          <FieldLabel>Source algorithm</FieldLabel>
          <figure className="overflow-hidden rounded-2xl border border-indigo-500/20 bg-slate-950/[0.96] shadow-[0_18px_40px_-28px_rgba(79,70,229,0.55)] dark:border-indigo-400/25">
            <figcaption className="flex items-center gap-1.5 border-b border-white/[0.08] bg-gradient-to-r from-indigo-500/20 to-rose-500/15 px-3 py-1.5">
              <Terminal className="h-3 w-3 shrink-0 text-indigo-100" strokeWidth={2} aria-hidden="true" />
              <EditableText
                label="Source algorithm label"
                value={code.label ?? ''}
                onChange={(value) => setAt(['notes', section.id, 'code', 'label'], value)}
                maxLength={CONTENT_LIMITS.codeLabel}
                className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-indigo-100"
              />
            </figcaption>
            <div className="px-3 py-2.5">
              <EditableText
                label="Source algorithm commands"
                value={code.source ?? ''}
                onChange={(value) => setAt(['notes', section.id, 'code', 'source'], value)}
                multiline
                rows={6}
                maxLength={CONTENT_LIMITS.codeSource}
                className="block font-mono text-[11px] leading-relaxed text-indigo-100/95"
              />
            </div>
          </figure>
        </div>
      ) : null}

      {singleTrap ? (
        <div className="mt-3 space-y-1.5 rounded-2xl border border-rose-500/20 bg-gradient-to-br from-rose-50/80 via-white/50 to-amber-50/50 px-3 py-2.5 dark:border-rose-400/20 dark:from-rose-400/[0.08] dark:via-white/[0.02] dark:to-amber-400/[0.05]">
          <FieldLabel>Examiner trap</FieldLabel>
          <EditableText
            label="Examiner trap title"
            value={singleTrap.title}
            onChange={(value) =>
              setAt(['notes', section.id, 'trap'], { title: value, body: singleTrap.body ?? '' })
            }
            maxLength={CONTENT_LIMITS.trapTitle}
            className="text-[11px] font-bold uppercase tracking-[0.1em] text-rose-600 dark:text-rose-300"
          />
          {singleTrap.body !== undefined ? (
            <EditableText
              label="Examiner trap body"
              value={singleTrap.body}
              onChange={(value) =>
                setAt(['notes', section.id, 'trap'], { title: singleTrap.title, body: value })
              }
              multiline
              maxLength={CONTENT_LIMITS.trapBody}
              className="text-[12.5px] leading-relaxed text-rose-950/90 dark:text-rose-100/90"
            />
          ) : null}
        </div>
      ) : null}

      {traps ? (
        <div className="mt-3 space-y-2">
          <FieldLabel>Examiner traps</FieldLabel>
          {traps.map((trap, trapIndex) => (
            <div
              key={trapIndex}
              className="space-y-1.5 rounded-2xl border border-rose-500/20 bg-gradient-to-br from-rose-50/80 via-white/50 to-amber-50/50 px-3 py-2.5 dark:border-rose-400/20 dark:from-rose-400/[0.08] dark:via-white/[0.02] dark:to-amber-400/[0.05]"
            >
              <EditableText
                label={`Trap ${trapIndex + 1} title`}
                value={trap.title}
                onChange={(value) =>
                  setAt(
                    ['notes', section.id, 'traps'],
                    traps.map((entry, entryIndex) =>
                      entryIndex === trapIndex ? { ...entry, title: value } : entry,
                    ),
                  )
                }
                maxLength={CONTENT_LIMITS.trapTitle}
                className="text-[11px] font-bold uppercase tracking-[0.1em] text-rose-600 dark:text-rose-300"
              />
              {trap.body !== undefined ? (
                <EditableText
                  label={`Trap ${trapIndex + 1} body`}
                  value={trap.body}
                  onChange={(value) =>
                    setAt(
                      ['notes', section.id, 'traps'],
                      traps.map((entry, entryIndex) =>
                        entryIndex === trapIndex ? { ...entry, body: value } : entry,
                      ),
                    )
                  }
                  multiline
                  maxLength={CONTENT_LIMITS.trapBody}
                  className="text-[12.5px] leading-relaxed text-rose-950/90 dark:text-rose-100/90"
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {section.pearls ? (
        <div className="mt-3 space-y-1.5">
          <FieldLabel>Golden rules</FieldLabel>
          {(override.pearls ?? section.pearls).map((pearl, pearlIndex) => (
            <div
              key={pearlIndex}
              className="flex items-start gap-2.5 rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-50/80 via-white/60 to-orange-50/40 px-3 py-2.5 dark:border-amber-400/20 dark:from-amber-400/[0.09] dark:via-white/[0.03] dark:to-orange-400/[0.05]"
            >
              <Sparkles className="mt-1 h-3.5 w-3.5 shrink-0 text-amber-500" strokeWidth={1.8} aria-hidden="true" />
              <EditableText
                label={`Golden rule ${pearlIndex + 1}`}
                value={pearl}
                onChange={(value) =>
                  updateStringArray('pearls', override.pearls ?? section.pearls ?? [], pearlIndex, value)
                }
                multiline
                maxLength={CONTENT_LIMITS.bullet}
                className="text-[12.5px] font-medium leading-relaxed text-amber-950 dark:text-amber-100"
              />
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
