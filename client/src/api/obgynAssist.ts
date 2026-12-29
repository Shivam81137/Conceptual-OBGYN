import { z } from 'zod';
import { apiRequest } from '@/api/client';
import { apiEnvelopeSchema } from '@/types/tracks';
import { normalizeMcqContext, type McqContext } from '@/lib/mcqContext';

export { buildMcqAskPrefill, normalizeMcqContext, type McqContext } from '@/lib/mcqContext';

/**
 * Client contract for POST /api/v1/ai/obgyn-assist.
 *
 * Request:  { prompt, mode, track, subject?, history?, mcqContext? } as JSON,
 *           or the same fields as multipart FormData when a document is
 *           attached (history and mcqContext travel as JSON strings there).
 *           mcqContext is the structured hand-off from a studio MCQ
 *           (“Ask AI Why”): the visible prompt stays short and human while
 *           the stem, options and chosen/correct indices travel typed.
 * Response: { answer, highYieldPearl, followUpQuestions, sourceTag,
 *             references, meta } — meta carries provenance (engine, model,
 *             track, mode, document, duration, subject, grounding,
 *             fallbackReason). Newer meta fields are optional so payloads
 *             from older servers still parse.
 */

export const obgynAssistEngineSchema = z.string().min(1);
export type ObgynAssistEngine = z.infer<typeof obgynAssistEngineSchema>;

export const obgynAssistModeSchema = z.enum(['ask', 'summarize_pdf', 'flashcards', 'mcq']);
export type ObgynAssistMode = z.infer<typeof obgynAssistModeSchema>;

/** Composer modes in the Clinical AI Studio UI. */
export type StudioModeInput = 'ask' | 'summarize' | 'flashcards' | 'mcq';

/** UI mode → wire mode for POST /ai/obgyn-assist. */
export function toObgynAssistMode(mode: StudioModeInput): ObgynAssistMode {
  switch (mode) {
    case 'summarize':
      return 'summarize_pdf';
    case 'flashcards':
      return 'flashcards';
    case 'mcq':
      return 'mcq';
    case 'ask':
    default:
      return 'ask';
  }
}

export const obgynAssistGroundingSchema = z.enum([
  'vault',
  'module',
  'document',
  'live-grounded',
  'live-ungrounded',
  'general',
  'uncovered',
]);
export type ObgynAssistGrounding = z.infer<typeof obgynAssistGroundingSchema>;

export const obgynAssistPayloadSchema = z.object({
  answer: z.string().min(1),
  /* Empty for small-talk/clarification replies — no pearl is fabricated. */
  highYieldPearl: z.string(),
  followUpQuestions: z.array(z.string().min(1)).default([]),
  sourceTag: z.string().min(1),
  /** Guideline/textbook citations; absent on legacy or curated responses. */
  references: z.array(z.string().min(1)).default([]),
  meta: z.object({
    engine: obgynAssistEngineSchema,
    model: z.string().nullable(),
    /** Accept both the short and the NEET_* spellings; normalise to UG/PG. */
    track: z
      .enum(['UG', 'PG', 'NEET_UG', 'NEET_PG'])
      .transform((track): 'UG' | 'PG' => (track === 'UG' || track === 'NEET_UG' ? 'UG' : 'PG')),
    mode: obgynAssistModeSchema,
    document: z
      .object({
        name: z.string(),
        kind: z.enum(['pdf', 'text']),
        characters: z.number(),
        pages: z.number().optional(),
        truncated: z.boolean().optional(),
      })
      .nullable(),
    durationMs: z.number(),
    generatedAtISO: z.string(),
    subject: z.string().min(1).optional(),
    grounding: obgynAssistGroundingSchema.optional(),
    fallbackReason: z.string().nullable().optional(),
  }),
});
export type ObgynAssistPayload = z.infer<typeof obgynAssistPayloadSchema>;

const obgynAssistEnvelopeSchema = apiEnvelopeSchema(obgynAssistPayloadSchema);

/* ------------------------------------------------------------------ history */

export interface ObgynAssistHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

/** At most this many prior messages are sent with a follow-up. */
export const MAX_HISTORY_TURNS = 6;
/** Each history message is truncated to this many characters. */
export const MAX_HISTORY_CHARS = 2000;

/**
 * Trims conversation history for the wire: keeps the most recent
 * {@link MAX_HISTORY_TURNS} messages, truncates each to
 * {@link MAX_HISTORY_CHARS} characters, and drops empty entries.
 */
export function truncateHistoryForRequest(
  turns: readonly ObgynAssistHistoryTurn[],
): ObgynAssistHistoryTurn[] {
  return turns
    .filter((turn) => turn.content.trim().length > 0)
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) => ({ role: turn.role, content: turn.content.slice(0, MAX_HISTORY_CHARS) }));
}

export interface ObgynAssistInput {
  /** Student prompt; the server answers from the curated vault when blank + document. */
  prompt: string;
  mode: ObgynAssistMode;
  track: 'NEET_UG' | 'NEET_PG';
  subject?: string;
  /** Prior conversation turns; truncated again here before sending. */
  history?: readonly ObgynAssistHistoryTurn[];
  /** Structured MCQ hand-off context; omitted when absent or unusable. */
  mcqContext?: McqContext | null;
  /** PDF or .txt only — images are not OCR'd and never leave the browser. */
  file?: File | null;
  signal?: AbortSignal;
}

/** JSON request body for POST /ai/obgyn-assist (exported for tests). */
export function buildObgynAssistBody(input: ObgynAssistInput): Record<string, unknown> {
  const history = truncateHistoryForRequest(input.history ?? []);
  const mcqContext = normalizeMcqContext(input.mcqContext);
  return {
    prompt: input.prompt,
    mode: input.mode,
    track: input.track,
    ...(input.subject ? { subject: input.subject } : {}),
    ...(history.length > 0 ? { history } : {}),
    ...(mcqContext ? { mcqContext } : {}),
  };
}

/** Multipart request body for POST /ai/obgyn-assist (exported for tests). */
export function buildObgynAssistFormData(input: ObgynAssistInput & { file: File }): FormData {
  const history = truncateHistoryForRequest(input.history ?? []);
  const mcqContext = normalizeMcqContext(input.mcqContext);
  const form = new FormData();
  form.append('prompt', input.prompt);
  form.append('mode', input.mode);
  form.append('track', input.track);
  if (input.subject) form.append('subject', input.subject);
  if (history.length > 0) form.append('history', JSON.stringify(history));
  if (mcqContext) form.append('mcqContext', JSON.stringify(mcqContext));
  form.append('file', input.file, input.file.name);
  return form;
}

/**
 * Builds multipart when a document is attached, JSON otherwise. The timeout is
 * generous because a live model may think for 30s+; there is no streaming, so
 * the UI shows an honest staged status while it waits.
 */
export async function requestObgynAssist(input: ObgynAssistInput): Promise<ObgynAssistPayload> {
  const options = {
    method: 'POST' as const,
    timeoutMs: 90_000,
    signal: input.signal,
  };

  if (input.file) {
    const envelope = await apiRequest('/ai/obgyn-assist', obgynAssistEnvelopeSchema, {
      ...options,
      body: buildObgynAssistFormData({ ...input, file: input.file }),
    });
    return envelope.data;
  }

  const envelope = await apiRequest('/ai/obgyn-assist', obgynAssistEnvelopeSchema, {
    ...options,
    body: JSON.stringify(buildObgynAssistBody(input)),
  });
  return envelope.data;
}
