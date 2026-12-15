import type { McqAnswerIndex } from '@/types/content';
import { CONTENT_LIMITS } from '@/types/content';
import type { StudioModule, StudioTrackTheme } from '@/data/studio';
import { cn } from '@/lib/utils';
import { useEditor } from './EditorContext';
import { EditableText } from './EditableField';

/**
 * Edit view for the rapid drill.
 *
 * Options are fixed at four (A–D) and the answer key is a radio, which mirrors
 * the exam format the module is written for. The stem, every option and the
 * explanation are writable; ids and order are not.
 */

const LETTERS = ['A', 'B', 'C', 'D'] as const;

export interface McqEditorListProps {
  module: StudioModule;
  theme: StudioTrackTheme;
}

export function McqEditorList({ module, theme }: McqEditorListProps): JSX.Element | null {
  const editor = useEditor();
  if (!editor) return null;

  const { draft, setAt } = editor;
  const overrides = draft.mcqs ?? {};

  return (
    <div className="space-y-3">
      <div>
        <p className="eyebrow text-[9.5px] tracking-[0.2em]">Clinical vignettes · editing</p>
        <h3 className="mt-1 text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
          {module.mcqs.length}-Question High-Yield Drill
        </h3>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          Pick the single correct option with the radio key, then tighten the explanation.
        </p>
      </div>

      {module.mcqs.map((mcq, questionIndex) => {
        const override = overrides[mcq.id] ?? {};
        const stem = override.stem ?? mcq.stem;
        const options = override.options ?? mcq.options;
        const answerIndex = override.answerIndex ?? mcq.answerIndex;
        const explanation = override.explanation ?? mcq.explanation;

        return (
          <fieldset
            key={mcq.id}
            aria-label={`Question ${questionIndex + 1}`}
            className="space-y-2 rounded-2xl border border-slate-900/[0.07] bg-white/60 p-3 dark:border-white/[0.09] dark:bg-white/[0.04]"
          >
            <legend className="flex items-center gap-2 px-1">
              <span
                className={cn(
                  'grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[9.5px] font-bold text-white shadow-sm',
                  theme.gradient,
                )}
                aria-hidden="true"
              >
                {questionIndex + 1}
              </span>
              <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                Question {String(questionIndex + 1).padStart(2, '0')}
              </span>
            </legend>

            <div className="space-y-1">
              <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                Stem
              </p>
              <EditableText
                label={`Question ${questionIndex + 1} stem`}
                value={stem}
                onChange={(value) => setAt(['mcqs', mcq.id, 'stem'], value)}
                multiline
                maxLength={CONTENT_LIMITS.mcq}
                className="text-[12px] font-semibold leading-snug text-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                Options — select the correct answer
              </p>
              {options.map((option, optionIndex) => {
                const letter = LETTERS[optionIndex] ?? String(optionIndex + 1);
                const isAnswer = answerIndex === optionIndex;

                return (
                  <div
                    key={optionIndex}
                    className={cn(
                      'flex items-start gap-2 rounded-xl border px-2 py-1.5 transition-colors',
                      isAnswer
                        ? 'border-emerald-500/35 bg-emerald-500/[0.06] dark:border-emerald-400/35 dark:bg-emerald-400/[0.06]'
                        : 'border-slate-900/[0.06] bg-white/50 dark:border-white/[0.07] dark:bg-white/[0.03]',
                    )}
                  >
                    <label className="flex shrink-0 cursor-pointer items-center gap-1.5 pt-1">
                      <input
                        type="radio"
                        name={`mcq-answer-${mcq.id}`}
                        checked={isAnswer}
                        onChange={() => setAt(['mcqs', mcq.id, 'answerIndex'], optionIndex as McqAnswerIndex)}
                        className="h-3 w-3 accent-emerald-600"
                        aria-label={`Mark option ${letter} as the correct answer for question ${questionIndex + 1}`}
                      />
                      <span
                        className={cn(
                          'grid h-4 w-4 place-items-center rounded-md text-[8.5px] font-bold',
                          isAnswer
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-900/[0.06] text-slate-500 dark:bg-white/[0.09] dark:text-slate-300',
                        )}
                        aria-hidden="true"
                      >
                        {letter}
                      </span>
                    </label>
                    <div className="min-w-0 flex-1">
                      <EditableText
                        label={`Question ${questionIndex + 1} option ${letter}`}
                        value={option}
                        onChange={(value) =>
                          setAt(
                            ['mcqs', mcq.id, 'options'],
                            options.map((entry, entryIndex) => (entryIndex === optionIndex ? value : entry)),
                          )
                        }
                        multiline
                        maxLength={CONTENT_LIMITS.mcq}
                        className="text-[11px] leading-snug text-slate-600 dark:text-slate-300"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-1">
              <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                Explanation
              </p>
              <EditableText
                label={`Question ${questionIndex + 1} explanation`}
                value={explanation}
                onChange={(value) => setAt(['mcqs', mcq.id, 'explanation'], value)}
                multiline
                maxLength={CONTENT_LIMITS.mcq}
                className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300"
              />
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
