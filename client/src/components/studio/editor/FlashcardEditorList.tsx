import { AlertTriangle } from 'lucide-react';
import type { StudioModule, StudioTrackTheme } from '@/data/studio';
import { CONTENT_LIMITS } from '@/types/content';
import { cn } from '@/lib/utils';
import { useEditor } from './EditorContext';
import { EditableText } from './EditableField';

/**
 * Edit view for the flashcard deck.
 *
 * Every card stays in curated order and only its two faces are writable, so a
 * saved override can never reorder or add cards. The authoring hint pushes for
 * a short back: a card that cannot be answered in one breath is a note, not a
 * flashcard.
 */

const BACK_HINT_LENGTH = 160;

function LengthMeter({
  length,
  warn = false,
}: {
  length: number;
  warn?: boolean;
}): JSX.Element {
  const overHint = warn && length > BACK_HINT_LENGTH;
  return (
    <div className="flex items-center justify-between gap-2">
      {overHint ? (
        <span className="inline-flex items-center gap-1 text-[9px] font-medium text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-2.5 w-2.5" strokeWidth={2.2} aria-hidden="true" />
          Long answer — aim for under {BACK_HINT_LENGTH} characters
        </span>
      ) : (
        <span />
      )}
      <span
        className={cn(
          'shrink-0 text-[9px] font-medium tabular-nums',
          overHint ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400 dark:text-slate-500',
        )}
      >
        {length}/{CONTENT_LIMITS.flashcard}
      </span>
    </div>
  );
}

export interface FlashcardEditorListProps {
  module: StudioModule;
  theme: StudioTrackTheme;
}

export function FlashcardEditorList({ module, theme }: FlashcardEditorListProps): JSX.Element | null {
  const editor = useEditor();
  if (!editor) return null;

  const { draft, setAt } = editor;
  const overrides = draft.flashcards ?? {};

  return (
    <div className="space-y-3">
      <div>
        <p className="eyebrow text-[9.5px] tracking-[0.2em]">Active recall · editing</p>
        <h3 className="mt-1 text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
          Flashcard Deck
        </h3>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          Question on the front, one-line answer on the back. Cards keep their order.
        </p>
      </div>

      {module.flashcards.map((card, cardIndex) => {
        const override = overrides[card.id] ?? {};
        const front = override.front ?? card.front;
        const back = override.back ?? card.back;

        return (
          <section
            key={card.id}
            aria-label={`Flashcard ${cardIndex + 1}`}
            className="space-y-2 rounded-2xl border border-slate-900/[0.07] bg-white/60 p-3 dark:border-white/[0.09] dark:bg-white/[0.04]"
          >
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br text-[9.5px] font-bold text-white shadow-sm',
                  theme.gradient,
                )}
                aria-hidden="true"
              >
                {cardIndex + 1}
              </span>
              <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                Card {String(cardIndex + 1).padStart(2, '0')}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                Front (question)
              </p>
              <EditableText
                label={`Flashcard ${cardIndex + 1} front`}
                value={front}
                onChange={(value) => setAt(['flashcards', card.id, 'front'], value)}
                multiline
                maxLength={CONTENT_LIMITS.flashcard}
                className="text-[13px] font-semibold leading-relaxed text-slate-800 dark:text-slate-100"
              />
              <LengthMeter length={front.length} />
            </div>

            <div className="space-y-1">
              <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                Back (answer)
              </p>
              <EditableText
                label={`Flashcard ${cardIndex + 1} back`}
                value={back}
                onChange={(value) => setAt(['flashcards', card.id, 'back'], value)}
                multiline
                maxLength={CONTENT_LIMITS.flashcard}
                className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300"
              />
              <LengthMeter length={back.length} warn />
            </div>
          </section>
        );
      })}
    </div>
  );
}
