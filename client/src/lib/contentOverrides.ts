import type { StudioMcq, StudioModule, StudioNoteSection } from '@/data/studio';
import type { ContentIndexEntry, McqOverride, ModuleOverride, NoteOverride } from '@/types/content';

/**
 * Applies saved content overrides over the curated module bundle.
 *
 * The curated module is the source of truth for structure, ids, diagrams and
 * anything the editor cannot change. Overrides only replace text that the
 * doctor saved, which keeps an old override harmless when the bundle changes.
 */

const MODULE_FIELDS = ['title', 'shortTitle', 'summary', 'tagline', 'weightage', 'sourceTag'] as const;

const isDefined = <T>(value: T | undefined): value is T => value !== undefined;

function moduleFieldPatch(entry: ContentIndexEntry | ModuleOverride): Partial<StudioModule> {
  const patch: Partial<StudioModule> = {};
  if (isDefined(entry.title)) patch.title = entry.title;
  if (isDefined(entry.shortTitle)) patch.shortTitle = entry.shortTitle;
  if (isDefined(entry.summary)) patch.summary = entry.summary;
  if (isDefined(entry.tagline)) patch.tagline = entry.tagline;
  if (isDefined(entry.weightage)) patch.weightage = entry.weightage;
  if (isDefined(entry.sourceTag)) patch.sourceTag = entry.sourceTag;
  return patch;
}

function mergeNoteSection(section: StudioNoteSection, override: NoteOverride): StudioNoteSection {
  const next: StudioNoteSection = { ...section };

  if (isDefined(override.heading)) next.heading = override.heading;
  if (isDefined(override.intro)) next.intro = override.intro;
  if (isDefined(override.bullets)) next.bullets = override.bullets;
  if (isDefined(override.flow)) next.flow = override.flow;
  if (isDefined(override.pearls)) next.pearls = override.pearls;
  if (isDefined(override.trap)) next.trap = { title: override.trap.title, body: override.trap.body };
  if (isDefined(override.traps)) next.traps = override.traps;
  if (isDefined(override.table)) {
    next.table = { head: override.table.head, rows: override.table.rows };
  }
  if (isDefined(override.code)) {
    // `language` is curated and never editable; keep it when it exists.
    next.code = {
      label: override.code.label ?? section.code?.label ?? '',
      source: override.code.source ?? section.code?.source ?? '',
      ...(isDefined(section.code?.language) ? { language: section.code.language } : {}),
    };
  }

  return next;
}

function mergeMcq(mcq: StudioMcq, override: McqOverride): StudioMcq {
  const next: StudioMcq = { ...mcq };
  if (isDefined(override.stem)) next.stem = override.stem;
  if (isDefined(override.options)) next.options = override.options;
  if (isDefined(override.answerIndex)) next.answerIndex = override.answerIndex;
  if (isDefined(override.explanation)) next.explanation = override.explanation;
  return next;
}

/** Directory-level merge: relabel a module card from the lightweight index. */
export function applyIndexEntry(module: StudioModule, entry: ContentIndexEntry | undefined): StudioModule {
  if (!entry) return module;
  return {
    ...module,
    ...moduleFieldPatch(entry),
    updatedAtISO: entry.updatedAtISO,
  };
}

/** Full merge: one module's saved override over its curated bundle entry. */
export function applyModuleOverride(
  module: StudioModule,
  override: ModuleOverride | null | undefined,
): StudioModule {
  if (!override) return module;

  const noteOverrides = override.notes ?? {};
  const cardOverrides = override.flashcards ?? {};
  const mcqOverrides = override.mcqs ?? {};

  const touchesNotes = module.notes.some((section) => isDefined(noteOverrides[section.id]));
  const touchesCards = module.flashcards.some((card) => isDefined(cardOverrides[card.id]));
  const touchesMcqs = module.mcqs.some((mcq) => isDefined(mcqOverrides[mcq.id]));
  const touchesModule = MODULE_FIELDS.some((field) => isDefined(override[field]));

  // An override that only references ids the bundle no longer has changes nothing.
  if (!touchesNotes && !touchesCards && !touchesMcqs && !touchesModule) return module;

  return {
    ...module,
    ...moduleFieldPatch(override),
    notes: module.notes.map((section) => {
      const note = noteOverrides[section.id];
      return note ? mergeNoteSection(section, note) : section;
    }),
    flashcards: module.flashcards.map((card) => {
      const patch = cardOverrides[card.id];
      if (!patch) return card;
      return {
        ...card,
        ...(isDefined(patch.front) ? { front: patch.front } : {}),
        ...(isDefined(patch.back) ? { back: patch.back } : {}),
      };
    }),
    mcqs: module.mcqs.map((mcq) => {
      const patch = mcqOverrides[mcq.id];
      return patch ? mergeMcq(mcq, patch) : mcq;
    }),
  };
}
