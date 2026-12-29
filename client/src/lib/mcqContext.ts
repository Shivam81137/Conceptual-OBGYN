/**
 * Structured MCQ hand-off context for the Clinical AI Studio.
 * Kept dependency-free so studio pages can build a hand-off without pulling
 * the API client (and zod) into their chunk; obgynAssist re-exports these
 * as part of the wire contract.
 */

/* ------------------------------------------------------------- mcqContext */

/**
 * Structured context for an “Ask AI Why” hand-off from a studio MCQ.
 * The server uses it to explain the exact question — why the key is correct
 * and where the chosen option traps — instead of re-parsing a quoted blob
 * out of the prompt. All fields beyond question/options are optional so
 * partial contexts (unanswered, no module) still travel.
 */
export interface McqContext {
  question: string;
  options: string[];
  chosenIndex?: number | null;
  correctIndex?: number | null;
  moduleId?: string;
  moduleTitle?: string;
  explanation?: string;
}

/**
 * Cleans a hand-off context for the wire: trims strings, drops blank
 * optional fields and out-of-range indices. Returns null when there is no
 * usable question + options pair, so callers simply omit the field.
 */
export function normalizeMcqContext(context: McqContext | null | undefined): McqContext | null {
  if (!context) return null;
  const question = context.question?.trim() ?? '';
  const options = (context.options ?? []).map((option) => option.trim()).filter(Boolean);
  if (!question || options.length < 2) return null;
  const indexOrNull = (value: number | null | undefined): number | null =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < options.length
      ? value
      : null;
  const moduleId = context.moduleId?.trim();
  const moduleTitle = context.moduleTitle?.trim();
  const explanation = context.explanation?.trim();
  return {
    question,
    options,
    chosenIndex: indexOrNull(context.chosenIndex),
    correctIndex: indexOrNull(context.correctIndex),
    ...(moduleId ? { moduleId } : {}),
    ...(moduleTitle ? { moduleTitle } : {}),
    ...(explanation ? { explanation } : {}),
  };
}

/**
 * Builds the concise, human display prompt + structured context for an
 * “Ask AI Why” hand-off. The transcript shows the short prompt (the card
 * renders the options from the context); the server gets everything typed.
 */
export function buildMcqAskPrefill(input: {
  stem: string;
  options: readonly string[];
  chosenIndex?: number | null;
  correctIndex?: number | null;
  moduleId?: string;
  moduleTitle?: string;
  explanation?: string;
}): { query: string; mcqContext: McqContext | null } {
  const mcqContext = normalizeMcqContext({
    question: input.stem,
    options: [...input.options],
    chosenIndex: input.chosenIndex ?? null,
    correctIndex: input.correctIndex ?? null,
    moduleId: input.moduleId,
    moduleTitle: input.moduleTitle,
    explanation: input.explanation,
  });
  const chosen =
    mcqContext && mcqContext.chosenIndex != null ? mcqContext.options[mcqContext.chosenIndex] : null;
  const correct =
    mcqContext && mcqContext.correctIndex != null ? mcqContext.options[mcqContext.correctIndex] : null;
  const lead =
    chosen && correct && chosen !== correct
      ? `I chose “${chosen}”. Why is “${correct}” correct?`
      : correct
        ? `Why is “${correct}” correct?`
        : 'Why is this answer correct?';
  return { query: `${lead}\n\n${input.stem.trim()}`, mcqContext };
}

