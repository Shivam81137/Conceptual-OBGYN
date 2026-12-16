# Module Content Editing — Design

**Date:** 2026-12-14
**Status:** Awaiting approval
**Scope:** Let a doctor edit the text of an existing module directly on the deployed
Vercel site, with a per-module Save button, and have every visitor see the change.

---

## 1. Problem

All module content ships inside the static client bundle
(`client/src/data/studio/modules/**`). Editing a typo, a dose or a pearl today
requires a code change, a commit and a redeploy. The doctor using the site does
not touch code, so there is no way for them to correct or improve content.

The site must gain an in-site editor that:

1. Looks and reads like the normal module page while editing (inline fields, not a
   separate CMS).
2. Has one Save action per module.
3. Persists to a shared store so students on any device see the edit.
4. Survives Vercel's read-only serverless filesystem.
5. Cannot be used to vandalise clinical content by a random visitor.

## 2. Decisions from discovery

| Question | Answer |
| --- | --- |
| Who sees a saved edit? | Everyone, on any device |
| What is editable in v1? | All text of existing items: module header fields, note sections, tables, flashcards, MCQs. No add/remove/reorder. |
| Editing gate | No login UI and no key. A hidden edit link (`?edit=1`) reveals the pencil + Save controls. |
| Persistence | Vercel Blob behind a Vercel Function at `/api/content` |

### 2.1 Security posture (accepted risk)

Per the approved decision, the write endpoint is **open**: there is no passcode or
secret. The edit control is hidden from students, but anyone who reads the bundle
or guesses `?edit=1` can open edit mode and POST to `/api/content`, changing
clinical text for every visitor. This is a deliberate trade-off, not an oversight.

Defence in depth that does **not** act as a gate:

- zod validation, per-field length caps and a 512 KB per-module cap reject junk.
- Requests whose `Origin` header is present and does not match the deployment are
  rejected (blocks cross-site drive-by writes; `curl` is unaffected).
- A best-effort in-memory rate limit (30 writes/minute per instance).
- Every module can be reverted to its curated text from the UI, and the curated
  text always ships in the bundle, so recovery is one click.

Rotating or adding a key later is a small change confined to `content-api/content.ts`.

## 3. Architecture

```
Browser (Vercel static build)
  ├─ GET  /api/content?track=NEET_PG              → lightweight override index
  ├─ GET  /api/content?track=NEET_PG&module=<id>  → one module's full override
  ├─ POST /api/content        (x-content-key)     → save one module
  └─ DELETE /api/content?...  (x-content-key)     → revert one module

Vercel Function  api/content.js  (bundled from content-api/content.ts)
  └─ @vercel/blob (private store, OIDC credentials)
       └─ content/<track>.json
          { version, updatedAtISO, modules: { [moduleId]: ModuleOverride } }

Local dev: Vite middleware at the same path → client/.data/content/<track>.json
(no Blob token required; same contract and validation)
```

The client currently points every API call at Render (`API_BASE_URL`). Content
calls must stay **same-origin**, so they use a small dedicated fetch helper that
calls `/api/content` directly — it does not go through `apiRequest`.

`vercel.json` needs no rewrite: Vercel checks the filesystem (functions) before
the `/api/v1/*` and SPA rewrites, so `/api/content` resolves to the function.

## 4. Data contract

Single source of truth: `client/src/types/content.ts` (zod + TS types), imported
by the client, `content-api/content.ts` and the Vite dev middleware.

```ts
type StringTriple = [string, string, string, string];

interface NoteOverride {
  heading?: string;
  intro?: string;
  bullets?: string[];
  flow?: string[];
  pearls?: string[];
  trap?: { title: string; body: string };
  traps?: { title: string; body?: string }[];
  table?: { head: string[]; rows: string[][] };
  code?: { label?: string; source?: string };
}

interface FlashcardOverride { front?: string; back?: string }
interface McqOverride {
  stem?: string;
  options?: StringTriple;
  answerIndex?: 0 | 1 | 2 | 3;
  explanation?: string;
}

interface ModuleOverride {
  title?: string;
  shortTitle?: string;
  summary?: string;
  tagline?: string;
  weightage?: string;
  sourceTag?: string;
  notes?: Record<string, NoteOverride>;      // keyed by section id
  flashcards?: Record<string, FlashcardOverride>; // keyed by card id
  mcqs?: Record<string, McqOverride>;        // keyed by mcq id
}

interface TrackContentDoc {
  version: number;
  updatedAtISO: string;
  modules: Record<string, ModuleOverride & { updatedAtISO: string }>;
}
```

Arrays (bullets, rows, options) are replaced wholesale when present. `bullets`,
`rows` and `options` keep their original length; validation rejects growth so the
reading layout cannot be broken.

**Editable:** everything above.
**Not editable in v1:** tags, duration, weightage boolean `highYield`, track/id,
adding/removing sections, cards, MCQs or table rows, diagram artwork
(`kind`/SVG), and `code.language`.

## 5. API

All responses use the existing envelope `{ success, data }` / `{ success:false, error }`.

### GET `/api/content?track=NEET_PG`
Returns the override index only (what the directory needs):

```ts
{ track, version, updatedAtISO, modules: {
  [moduleId]: { title?, summary?, tagline?, weightage?, sourceTag?, updatedAtISO }
} }
```

Read with `Cache-Control: no-store`.

### GET `/api/content?track=NEET_PG&module=<id>`
Returns `{ moduleId, version, updatedAtISO, override }` or `override: null`.

### POST `/api/content`
Body `{ track, moduleId, baseVersion, override }`. Merges the override into the
module (full replace of that module's override) and bumps `version`:

```ts
{ moduleId, version, updatedAtISO }
```

- 409 `content version conflict` when `baseVersion !== doc.version`, with the
  current `{ version, updatedAtISO }` so the client can reload
- 422 validation failure (size, length, unknown shape)
- 429 rate limit

### DELETE `/api/content?track=...&module=<id>`
Clears the module override ("Revert to original").

### Consistency and races
The Blob adapter reads with `get(path, { access: 'private', useCache: false })`
(consistent read), then writes with `put(path, ..., { allowOverwrite: true,
ifMatch: etag })`. A failed precondition retries once; a persistent failure
returns 409. The dev file adapter serialises writes through a promise chain.

## 6. Client architecture

New files under `client/src/`:

- `types/content.ts` — contract (shared with the function)
- `api/content.ts` — same-origin fetch helpers + zod validation
- `api/useContentOverrides.ts` — React Query hooks:
  - `useContentIndex(track)` — index for the directory; `staleTime: 30s`
  - `useContentModule(moduleId, enabled)` — full override for the open module
- `lib/contentOverrides.ts` — `applyModuleOverride(module, override)` and
  `applyIndexOverride(module, indexEntry)`
- `lib/editMode.ts` — read `?edit=1`, persist the unlocked flag, strip it from URL
- `store/useContentEditStore.ts` — edit-mode state, draft override, dirty flag,
  localStorage draft autosave per module
- `components/studio/editor/*` — `ModuleEditorProvider`, `EditableText`,
  `EditableTextArea`, `EditableList`, `ModuleSaveBar`, `ModuleDetailsEditor`,
  `FlashcardEditorList`, `McqEditorList`

Integration points:

- `useStudioModules` (or `TrackModuleDirectoryPage`) merges `useContentIndex` into
  the module list so directory titles/summaries/updated dates reflect edits and
  search picks them up.
- `TrackModuleDirectoryPage` fetches `useContentModule(activeModule.id)` and
  passes the merged module to `ConceptNotes`, `FlashcardDeck` and `McqRail`.
- Those three components gain an optional editor context: when editing, text nodes
  become inputs/textareas styled to match the reading layout.
- `Navbar` is already hidden on `/track/*`, so no change.

Offline: last successful index and module overrides are cached in localStorage
and shown immediately; a failed fetch silently falls back to curated content.

## 7. Editing UX

**Unlocking.** Open `/track/pg?edit=1` once → the unlocked flag is stored in
`localStorage` and the query string is stripped → a small pencil appears in the
module header. `?edit=0` relocks that browser and is stripped the same way.
Students never see the control.

**Edit mode.** Tapping the pencil:
1. Opens the active module in edit mode; the module-details panel (title,
   short title, summary, tagline, weightage, source tag) appears above the tabs.
2. The Notes tab renders the same sections with editable heading/intro/bullets/
   flow/pearls/traps/table cells/code label+source.
3. The Flashcards tab becomes a stacked list of 15 editable cards (front, back,
   live character count; warn above 160 characters on the back).
4. The MCQ tab becomes a stacked editor (stem, A–D options, answer radio,
   explanation).
5. The Simulator tab is not editable; it is hidden while editing.

**Save bar.** Fixed above the safe area, with the page reserving its measured
height: status line · Discard · Revert · Exit · Save module.
States: idle ("Unsaved changes · kept on this device if you leave") → saving
(spinner) → saved ("Saved just now", check, fades after 4 s)
or error ("The save failed… · Retry", draft preserved). Save is disabled when
clean. A 409 replaces Retry with **Load latest**, which rebases the draft onto
the server version instead of retrying a stale write. A "Revert" action lives
behind a confirm in the same bar.

**Guards.** `beforeunload` while dirty; a confirm dialog when switching module or
leaving edit mode with unsaved changes. Drafts are also written to localStorage
per module and offered back after a refresh ("Restore unsaved draft?"). Drafts
are read leniently so a field cleared to be retyped is not discarded; the strict
schema is applied on Save and names the offending field.

**Responsive.** Editors are full-width; textareas auto-grow; the save bar sits
above `env(safe-area-inset-bottom)`; table editing scrolls horizontally exactly as
the read view does. No new horizontal overflow at 390 px.

**A11y.** Inputs keep the visible text as their accessible name via `aria-label`;
the save bar is a `role="status"` region for saved/error announcements; all
controls are keyboard reachable; reduced motion is respected.

## 8. Validation limits (server)

| Field | Limit |
| --- | --- |
| Whole module override | 512 KB |
| Title / shortTitle / weightage | 200 chars |
| Summary | 4 000 chars |
| Tagline / intro | 1 000 chars |
| Bullet / pearl / flow step | 1 200 chars |
| Table cell | 400 chars |
| Flashcard front / back | 600 chars |
| MCQ stem / option / explanation | 1 500 chars |

Empty strings are allowed only where the source can omit the field (e.g. `intro`,
`tagline`); required fields (headings, stems, options) must stay non-empty.

## 9. Local development

`vite.config.ts` gains a dev-only middleware for `/api/content` that writes
`client/.data/content/<track>.json`. The existing `/api` proxy excludes
`/api/content` via a `bypass` function so the middleware receives the request.
This exercises the full edit/save/merge/draft flow locally without `vercel dev`.

## 10. Deployment steps (one-time, by the site owner)

1. Vercel dashboard → project → **Storage → Create → Blob**.
2. Access: **Private**. Name it e.g. `conceptual-obgyn-content`.
3. Connect it to the project for Production + Preview. Vercel adds
   `BLOB_STORE_ID` / OIDC credentials automatically — no token to paste.
4. Deploy. Edit mode is unlocked by appending `?edit=1` to any track URL.

Rollback: delete the blob, or use "Revert to original" per module in the UI.
Unsetting the Blob connection makes reads fall back to curated content and writes
fail with a retryable error.

## 11. File map

```
content-api/content.ts                 Vercel function source (new)
api/content.js                         bundled function output (built)
tsconfig.api.json                      typecheck for the function (new)
client/src/types/content.ts            contract (new)
client/src/api/content.ts              same-origin fetches (new)
client/src/api/useContentOverrides.ts  React Query hooks (new)
client/src/lib/contentOverrides.ts     merge logic (new)
client/src/lib/editMode.ts             edit-link handling (new)
client/src/store/useContentEditStore.ts editor state + draft autosave (new)
client/src/components/studio/editor/*  editor primitives + panels (new)
client/src/components/studio/ConceptNotes.tsx    editable branches
client/src/components/studio/FlashcardDeck.tsx   editor list branch
client/src/components/studio/McqRail.tsx         editor list branch
client/src/components/studio/TrackModuleDirectoryPage.tsx  wiring, pencil, save bar
client/vite.config.ts                  dev middleware + proxy bypass
client/vercel.json                     CSP unchanged (connect-src 'self' already allows /api)
package.json                           @vercel/blob, @vercel/node, typecheck:api
docs/ARCHITECTURE.md                   one-paragraph note (optional)
```

## 12. Verification plan

- Local: unlock with `?edit=1`, edit every field type, save, reload, confirm
  persistence and that a second browser profile sees the edit.
- Dirty guards: switch module, refresh, close tab, revert, retry after a forced
  500 (simulate by stopping the dev server).
- Version conflict: open two tabs, save in one, save in the other, expect 409 and
  a preserved draft.
- Layout: 1440 / 768 / 390 px in light and dark, edit + read modes, zero
  horizontal overflow, flashcards still 232 px, no clipped text.
- `npm run typecheck` (client + server + api) and `npm run build:client`.
- Production smoke test on the Vercel deployment: save one sacrificial string,
  verify it in a private window, then revert it.

## 13. Non-goals (v1)

- Creating or deleting modules.
- Adding/removing/reordering note sections, table rows, flashcards or MCQs.
- Editing diagrams, simulators or the MCQ "Ask AI" behaviour.
- Multi-editor accounts, audit log, approval workflow.
- Editing offline; saves require a connection (drafts survive).

## 14. Risks

| Risk | Mitigation |
| --- | --- |
| Blob read-after-write cache | private store + `get(useCache:false)` + `no-store` responses |
| Lost update between two devices | `baseVersion` check + Blob `ifMatch` |
| Layout breakage from long text | server length caps; auto-grow inputs; mobile QA |
| Open write endpoint (accepted) | validation + caps + same-origin check + rate limit; one-click revert per module |
| Function accidentally shadowed by the SPA rewrite | functions resolve before rewrites; verified with a production smoke test |
| Blob outage | reads fall back to curated content; saves show a retry error and keep the draft |

## 15. Approval

Approved 2026-12-14 with the key check removed (open write endpoint, accepted
risk). Deployment: the site owner will create the private Vercel Blob store and
connect it to the project.
