import { z } from 'zod';
import { trackIdSchema } from './tracks';

/**
 * Content override contract — the single source of truth shared by the client,
 * the Vercel function (`api/content.ts`) and the local dev middleware.
 *
 * An override patches the curated module that ships in the client bundle; it
 * never replaces it. Every field is optional so a module override only carries
 * what the doctor actually changed.
 *
 * Imported by the Vercel function, so this file must stay bundler-friendly:
 * zod plus one relative import, no `@/` alias.
 */

export const CONTENT_LIMITS = {
  moduleTitle: 200,
  shortTitle: 200,
  heading: 200,
  weightage: 200,
  sourceTag: 200,
  summary: 4000,
  tagline: 1000,
  intro: 1000,
  bullet: 1200,
  trapTitle: 200,
  trapBody: 1000,
  tableCell: 400,
  codeLabel: 200,
  codeSource: 20_000,
  flashcard: 600,
  mcq: 1500,
  moduleId: 120,
  /** Structural caps — generous headroom over the curated corpus. */
  maxBullets: 20,
  maxFlow: 20,
  maxPearls: 20,
  maxTraps: 8,
  maxTableColumns: 12,
  maxTableRows: 40,
  /** Whole-override cap enforced by the server on the serialised JSON. */
  maxModuleBytes: 512 * 1024,
} as const;

const text = (max: number, min = 0) => z.string().min(min).max(max);
const entryId = text(CONTENT_LIMITS.moduleId, 1);

/**
 * Draft copies relax the min-length rules only. A doctor may clear a heading or
 * a bullet to retype it, and that transient state must survive a reload; the
 * strict schemas still gate the server write and the 422 response names the
 * problem then. Caps and unknown-key rejection stay identical.
 */
const buildNoteOverrideSchema = (strictText: boolean) => {
  const t = (max: number) => text(max, strictText ? 1 : 0);
  return z
    .object({
      heading: t(CONTENT_LIMITS.heading).optional(),
      intro: text(CONTENT_LIMITS.intro).optional(),
      bullets: z.array(t(CONTENT_LIMITS.bullet)).max(CONTENT_LIMITS.maxBullets).optional(),
      flow: z.array(t(CONTENT_LIMITS.bullet)).max(CONTENT_LIMITS.maxFlow).optional(),
      pearls: z.array(t(CONTENT_LIMITS.bullet)).max(CONTENT_LIMITS.maxPearls).optional(),
      trap: z
        .object({
          title: t(CONTENT_LIMITS.trapTitle),
          body: text(CONTENT_LIMITS.trapBody),
        })
        .strict()
        .optional(),
      traps: z
        .array(
          z
            .object({
              title: t(CONTENT_LIMITS.trapTitle),
              body: text(CONTENT_LIMITS.trapBody).optional(),
            })
            .strict(),
        )
        .max(CONTENT_LIMITS.maxTraps)
        .optional(),
      table: z
        .object({
          head: z.array(t(CONTENT_LIMITS.tableCell)).min(1).max(CONTENT_LIMITS.maxTableColumns),
          rows: z
            .array(z.array(t(CONTENT_LIMITS.tableCell)).min(1).max(CONTENT_LIMITS.maxTableColumns))
            .max(CONTENT_LIMITS.maxTableRows),
        })
        .strict()
        .optional(),
      code: z
        .object({
          label: text(CONTENT_LIMITS.codeLabel).optional(),
          source: text(CONTENT_LIMITS.codeSource).optional(),
        })
        .strict()
        .optional(),
    })
    .strict();
};

export const noteOverrideSchema = buildNoteOverrideSchema(true);
const noteOverrideDraftSchema = buildNoteOverrideSchema(false);
export type NoteOverride = z.infer<typeof noteOverrideSchema>;

const buildFlashcardOverrideSchema = (strictText: boolean) => {
  const t = (max: number) => text(max, strictText ? 1 : 0);
  return z
    .object({
      front: t(CONTENT_LIMITS.flashcard).optional(),
      back: t(CONTENT_LIMITS.flashcard).optional(),
    })
    .strict();
};

export const flashcardOverrideSchema = buildFlashcardOverrideSchema(true);
const flashcardOverrideDraftSchema = buildFlashcardOverrideSchema(false);
export type FlashcardOverride = z.infer<typeof flashcardOverrideSchema>;

export const mcqAnswerIndexSchema = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
export type McqAnswerIndex = z.infer<typeof mcqAnswerIndexSchema>;

const buildMcqOverrideSchema = (strictText: boolean) => {
  const option = text(CONTENT_LIMITS.mcq, strictText ? 1 : 0);
  return z
    .object({
      stem: option.optional(),
      options: z.tuple([option, option, option, option]).optional(),
      answerIndex: mcqAnswerIndexSchema.optional(),
      explanation: option.optional(),
    })
    .strict();
};

export const mcqOverrideSchema = buildMcqOverrideSchema(true);
const mcqOverrideDraftSchema = buildMcqOverrideSchema(false);
export type McqOverride = z.infer<typeof mcqOverrideSchema>;

const buildModuleOverrideSchema = (strictText: boolean) => {
  const t = (max: number) => text(max, strictText ? 1 : 0);
  return z
    .object({
      title: t(CONTENT_LIMITS.moduleTitle).optional(),
      shortTitle: t(CONTENT_LIMITS.shortTitle).optional(),
      summary: t(CONTENT_LIMITS.summary).optional(),
      tagline: text(CONTENT_LIMITS.tagline).optional(),
      weightage: t(CONTENT_LIMITS.weightage).optional(),
      sourceTag: t(CONTENT_LIMITS.sourceTag).optional(),
      notes: z.record(entryId, strictText ? noteOverrideSchema : noteOverrideDraftSchema).optional(),
      flashcards: z
        .record(entryId, strictText ? flashcardOverrideSchema : flashcardOverrideDraftSchema)
        .optional(),
      mcqs: z.record(entryId, strictText ? mcqOverrideSchema : mcqOverrideDraftSchema).optional(),
    })
    .strict();
};

export const moduleOverrideSchema = buildModuleOverrideSchema(true);
export const moduleOverrideDraftSchema = buildModuleOverrideSchema(false);
export type ModuleOverride = z.infer<typeof moduleOverrideSchema>;

/** Directory-level projection — just enough to relabel a module card. */
export const contentIndexEntrySchema = z
  .object({
    title: text(CONTENT_LIMITS.moduleTitle, 1).optional(),
    shortTitle: text(CONTENT_LIMITS.shortTitle, 1).optional(),
    summary: text(CONTENT_LIMITS.summary, 1).optional(),
    tagline: text(CONTENT_LIMITS.tagline).optional(),
    weightage: text(CONTENT_LIMITS.weightage, 1).optional(),
    sourceTag: text(CONTENT_LIMITS.sourceTag, 1).optional(),
    updatedAtISO: z.string().datetime(),
  })
  .strict();
export type ContentIndexEntry = z.infer<typeof contentIndexEntrySchema>;

export const contentIndexSchema = z
  .object({
    track: trackIdSchema,
    version: z.number().int().nonnegative(),
    updatedAtISO: z.string().datetime(),
    modules: z.record(entryId, contentIndexEntrySchema),
  })
  .strict();
export type ContentIndex = z.infer<typeof contentIndexSchema>;

/** One module override plus the timestamp the track document records for it. */
export const storedModuleOverrideSchema = moduleOverrideSchema.extend({
  updatedAtISO: z.string().datetime(),
});
export type StoredModuleOverride = z.infer<typeof storedModuleOverrideSchema>;

/** Stored document shape: one blob per track. */
export const trackContentDocSchema = z
  .object({
    version: z.number().int().nonnegative(),
    updatedAtISO: z.string().datetime(),
    modules: z.record(entryId, storedModuleOverrideSchema),
  })
  .strict();
export type TrackContentDoc = z.infer<typeof trackContentDocSchema>;

export const moduleOverrideResponseSchema = z
  .object({
    moduleId: entryId,
    version: z.number().int().nonnegative(),
    updatedAtISO: z.string().datetime(),
    override: moduleOverrideSchema.nullable(),
  })
  .strict();
export type ModuleOverrideResponse = z.infer<typeof moduleOverrideResponseSchema>;

export const saveOverrideRequestSchema = z
  .object({
    track: trackIdSchema,
    moduleId: entryId,
    baseVersion: z.number().int().nonnegative(),
    override: moduleOverrideSchema,
  })
  .strict();
export type SaveOverrideRequest = z.infer<typeof saveOverrideRequestSchema>;

export const saveOverrideResultSchema = z
  .object({
    moduleId: entryId,
    version: z.number().int().nonnegative(),
    updatedAtISO: z.string().datetime(),
  })
  .strict();
export type SaveOverrideResult = z.infer<typeof saveOverrideResultSchema>;
