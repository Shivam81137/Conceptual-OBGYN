# Module Content Editing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a doctor edit the text of an existing module on the deployed site, press a per-module Save button, and have every visitor see the change.

**Architecture:** A private Vercel Blob JSON document per track (`content/<track>.json`) is read and written by a single Vercel Function at `/api/content`. The client fetches a lightweight override index for the directory and one module's full override when it is opened, then deep-merges it over the curated module from the bundle. An in-place editor (unlocked by `?edit=1`) edits a draft override, and the Save bar writes it back with a version check.

**Tech Stack:** TypeScript, React 18, Zustand, TanStack Query, zod, Vite 5, Vitest, `@vercel/blob`, `@vercel/node`.

**Spec:** `docs/superpowers/specs/2026-12-14-module-inline-editing-design.md`

## Global Constraints

- **Do not run `git commit`.** The user keeps the working tree uncommitted until they ask. Every task ends with verification, not a commit.
- Do not modify the curated module files in `client/src/data/studio/modules/**`; edits exist only as overrides.
- No authentication or passcode: the write endpoint is open by the user's explicit decision. Keep validation, caps, same-origin check and rate limit.
- Content calls are **same-origin** (`/api/content`), never through `API_BASE_URL` (which points at Render).
- v1 edits existing text only: no adding, deleting or reordering sections, rows, cards or MCQs.
- Arrays keep their curated length. Flashcard deck stays `h-[232px]`; warn when a back exceeds 160 characters.
- Response envelope: `{ success: true, requestId, data }` or `{ success: false, requestId, error: { code, message } }`.
- Must pass `npm run typecheck`, `npm run test`, `npm run build:client`. No new horizontal overflow at 390 px.
- Server caps from the spec: module override ≤ 512 KB, title/shortTitle/weightage ≤ 200, summary ≤ 4000, tagline/intro ≤ 1000, bullet/pearl/flow step ≤ 1200, table cell ≤ 400, flashcard front/back ≤ 600, MCQ stem/option/explanation ≤ 1500.

## Review Focus

- **Long text and wide tables in the editors at 390 px** — inputs must wrap, tables scroll horizontally inside the same frame as the reader, and the sticky save bar must never sit under content or off-screen.
- **Saving while the network is down or the function returns 500** — the draft must survive, the button must return to an actionable retry state, and the UI must never show "Saved".
- **Two tabs saving the same module** — the second save must receive a visible version conflict and keep its draft, never silently overwrite the first.
- **Overrides keyed to ids that no longer exist** (a section, card or MCQ removed from the bundle later) — the module must still render the curated content with no crash.
- **A visitor who opens `?edit=1` by accident** — nothing may persist until Save is pressed, and Discard/exit must restore the curated view exactly.

---

### Task 1: Content contract and test harness

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (root: `test` script, `vitest` dev dependency)
- Create: `client/src/types/content.ts`
- Test: `client/src/types/content.test.ts`

**Interfaces:**
- Produces: `noteOverrideSchema`, `flashcardOverrideSchema`, `mcqOverrideSchema`, `moduleOverrideSchema`, `contentIndexEntrySchema`, `contentIndexSchema`, `trackContentDocSchema`, `moduleOverrideResponseSchema`, `saveOverrideRequestSchema`, `saveOverrideResultSchema`
- Produces types: `NoteOverride`, `FlashcardOverride`, `McqOverride`, `ModuleOverride`, `ContentIndexEntry`, `ContentIndex`, `TrackContentDoc`, `ModuleOverrideResponse`, `SaveOverrideRequest`, `SaveOverrideResult`
- Consumes: `trackIdSchema` from **`./tracks`** (relative import, not `@/types/tracks`, so the Vercel function can bundle this file)

- [ ] **Step 1: Install Vitest at the repo root**

Run: `npm install -D vitest`
Expected: `vitest` in root `devDependencies`, lockfile updated.

- [ ] **Step 2: Create `vitest.config.ts`**

```ts
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./client/src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['client/src/**/*.test.ts', 'client/dev/**/*.test.ts', 'api/**/*.test.ts'],
  },
});
```

Add `"test": "vitest run"` to the root `package.json` scripts.

- [ ] **Step 3: Write the failing contract test**

`client/src/types/content.test.ts` — assert exactly these:

```ts
import { describe, expect, it } from 'vitest';
import { moduleOverrideSchema, saveOverrideRequestSchema, trackContentDocSchema } from './content';

const valid = {
  title: 'Hepatitis B in Pregnancy',
  notes: { 'hbv-framework': { heading: 'Why prevention matters', bullets: ['One', 'Two'] } },
  flashcards: { 'hbv-1': { front: 'Threshold?', back: '200,000 IU/mL' } },
  mcqs: { 'hbv-q1': { stem: 'Best next step?', options: ['A', 'B', 'C', 'D'], answerIndex: 1 } },
};
```

Required assertions:
1. `moduleOverrideSchema.safeParse(valid).success === true`.
2. A heading of `'x'.repeat(201)` fails.
3. `answerIndex: 4` fails; `answerIndex: 3` passes.
4. An unknown key (`{ ...valid, extra: true }`) and an unknown note key fail (schemas are `.strict()`).
5. `saveOverrideRequestSchema.safeParse({ track: 'NEET_PG', moduleId: 'pg-mod-1', baseVersion: 0, override: valid }).success === true`; `track: 'NEET_UG2'` and `baseVersion: -1` fail.
6. `trackContentDocSchema` requires `version` (integer ≥ 0) and `updatedAtISO` (ISO datetime); `{ version: 1, updatedAtISO: 'nope', modules: {} }` fails.

- [ ] **Step 4: Run the test and confirm it fails**

Run: `npm test -- client/src/types/content.test.ts`
Expected: FAIL with "Cannot find module './content'".

- [ ] **Step 5: Implement `client/src/types/content.ts`**

All `z.object(...)` calls use `.strict()`. Limits come from Global Constraints. `options` is a fixed 4-tuple: `z.tuple([...four string schemas])`. `trackContentDocSchema` is:

```ts
z.object({
  version: z.number().int().nonnegative(),
  updatedAtISO: z.string().datetime(),
  modules: z.record(z.string().min(1).max(120), moduleOverrideSchema.extend({
    updatedAtISO: z.string().datetime(),
  })),
}).strict()
```

`moduleOverrideResponseSchema` is `{ moduleId: string, version: int ≥ 0, updatedAtISO: datetime, override: moduleOverrideSchema.nullable() }`. `saveOverrideResultSchema` is `{ moduleId, version, updatedAtISO }`. Export inferred types.

- [ ] **Step 6: Run the test and the client typecheck**

Run: `npm test -- client/src/types/content.test.ts` → PASS.
Run: `npm run typecheck` → PASS.

---

### Task 2: Override merge

**Files:**
- Create: `client/src/lib/contentOverrides.ts`
- Test: `client/src/lib/contentOverrides.test.ts`

**Interfaces:**
- Consumes: `StudioModule` from `@/data/studio`; `ModuleOverride`, `ContentIndexEntry` from `@/types/content`
- Produces: `applyIndexEntry(module: StudioModule, entry: ContentIndexEntry | undefined): StudioModule`, `applyModuleOverride(module: StudioModule, override: ModuleOverride | null | undefined): StudioModule`

- [ ] **Step 1: Write the failing merge test**

Build a minimal fixture module (`id`, `notes` with two sections including a table and a `code`, two flashcards, one MCQ). Assert:
1. `applyIndexEntry` replaces `title`, `summary`, `tagline`, `weightage`, `sourceTag`, `updatedAtISO`; fields absent from the entry are unchanged.
2. `applyModuleOverride(module, null)` and `applyModuleOverride(module, {})` return `module` by identity (`toBe`).
3. A note override changes only that section's `heading`/`intro`/`bullets`; the other section is unchanged.
4. An override for `notes['does-not-exist']` is ignored and the module still renders its curated notes.
5. Table `rows` and `head` are replaced; `code.language` and `diagram` survive untouched.
6. Flashcard `front`/`back` and MCQ `options`/`answerIndex`/`explanation` are replaced; card and MCQ ids are preserved in curated order.
7. Module-level `title`/`shortTitle`/`summary`/`tagline`/`weightage`/`sourceTag` are replaced.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npm test -- client/src/lib/contentOverrides.test.ts`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement the merge**

Iterate curated `module.notes` and merge by `section.id`; iterate `module.flashcards` / `module.mcqs` by id. Return stable quantities: return `module` unchanged when there is nothing to apply. Arrays are replaced wholesale when the override key is defined. Never drop curated `diagram`, `code.language` or ids.

- [ ] **Step 4: Run the test and typecheck**

Run: `npm test -- client/src/lib/contentOverrides.test.ts` → PASS.
Run: `npm run typecheck` → PASS.

---

### Task 3: localStorage cache

**Files:**
- Create: `client/src/lib/contentCache.ts`
- Test: `client/src/lib/contentCache.test.ts`

**Interfaces:**
- Produces: `readIndexCache(track, storage?)`, `writeIndexCache(track, index, storage?)`, `readModuleCache(track, moduleId, storage?)`, `writeModuleCache(track, moduleId, response, storage?)`, `clearContentCache(storage?)`
- Storage parameter type: `Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>`, defaulting to `localStorage`
- Keys: `obgyn-content-index:<track>`, `obgyn-content-module:<track>:<moduleId>`

- [ ] **Step 1: Write the failing cache test**

Use an in-memory `Map` as storage. Assert: round-trip of an index and a module response; invalid JSON returns `null`; a payload that fails the schema returns `null`; a `setItem` that throws (quota) does not throw out of `writeIndexCache`; `clearContentCache` removes every `obgyn-content-` key.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npm test -- client/src/lib/contentCache.test.ts` → FAIL.

- [ ] **Step 3: Implement the cache**

Validate on read with `contentIndexSchema` / `moduleOverrideResponseSchema`. Wrap every storage call in `try/catch` and return `null`/void.

- [ ] **Step 4: Run the test and typecheck**

Run: `npm test -- client/src/lib/contentCache.test.ts` → PASS.
Run: `npm run typecheck` → PASS.

---

### Task 4: Client content API

**Files:**
- Create: `client/src/api/content.ts`
- Test: `client/src/api/content.test.ts`

**Interfaces:**
- Consumes: `apiEnvelopeSchema` from `@/types/tracks`, `ApiError` from `@/api/client`, the schemas from Task 1
- Produces: `fetchContentIndex(track, signal?)`, `fetchModuleOverride(track, moduleId, signal?)`, `saveModuleOverride(request, signal?)`, `revertModuleOverride(track, moduleId, signal?)`

- [ ] **Step 1: Write the failing API test**

Stub `fetch` with `vi.stubGlobal`. Assert:
1. `fetchContentIndex('NEET_PG')` calls `/api/content?track=NEET_PG` (relative, not the Render origin) with `cache: 'no-store'`.
2. A valid envelope returns `data`; a missing `requestId` throws `ApiError` with `code === 'SCHEMA_MISMATCH'`.
3. A 409 body `{ success: false, requestId, error: { code: 'CONTENT_VERSION_CONFLICT', message: '...' } }` throws `ApiError` with `status === 409` and that `code`.
4. `saveModuleOverride` issues `POST` with `content-type: application/json` and the request body serialised.
5. `revertModuleOverride` issues `DELETE` to `/api/content?track=NEET_PG&module=<id>`.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npm test -- client/src/api/content.test.ts` → FAIL.

- [ ] **Step 3: Implement the API**

One internal `contentRequest(path, schema, init)` helper: `fetch` with `AbortController` (12 000 ms), `credentials: 'omit'`, `cache: 'no-store'`, parse JSON, unwrap `apiEnvelopeSchema`, throw `ApiError` with the server's `code`/`message` on failure. POST body is `JSON.stringify(request)`. `revertModuleOverride` returns void.

- [ ] **Step 4: Run the test and typecheck**

Run: `npm test -- client/src/api/content.test.ts` → PASS.
Run: `npm run typecheck` → PASS.

---

### Task 5: Server core

**Files:**
- Create: `api/content-core.ts`
- Test: `api/content-core.test.ts`

**Interfaces:**
- Consumes: `TrackId` (`client/src/types/tracks.ts` via `@/types/tracks`), schemas/types from Task 1
- Produces:
  - `class ContentConflictError extends Error { version: number; updatedAtISO: string }` (API-level, returned as 409)
  - `class ContentStoreConflictError extends Error` (adapter-level precondition failure)
  - `class ContentValidationError extends Error`
  - `interface ContentStore { read(track): Promise<{ doc: TrackContentDoc; etag: string | null } | null>; write(track, doc, etag): Promise<void> }` (`write` throws `ContentStoreConflictError`)
  - `emptyTrackDoc(): TrackContentDoc`
  - `getContentIndex(store, track): Promise<ContentIndex>`
  - `getModuleOverride(store, track, moduleId): Promise<ModuleOverrideResponse>`
  - `writeModuleOverride(store, request): Promise<SaveOverrideResult>`
  - `clearModuleOverride(store, track, moduleId): Promise<SaveOverrideResult>`

- [ ] **Step 1: Write the failing core test**

Implement an `InMemoryStore` in the test (`read` returns the last doc + an incrementing etag; `write` throws `ContentStoreConflictError` when the passed etag differs). Assert:
1. An empty store returns an index with `track`, `version: 0` and `modules: {}`; `getModuleOverride` returns `override: null`.
2. `writeModuleOverride` with `baseVersion: 0` stores the override, returns `version: 1`, and the index now contains that module's title/summary/updatedAtISO.
3. A second save with a stale `baseVersion: 0` throws `ContentConflictError` carrying the current version; the stored doc is unchanged.
4. Saving an override with a `notes` heading over the cap throws `ContentValidationError`.
5. A store `write` that fails once with `ContentStoreConflictError` is retried once with a freshly read doc and succeeds.
6. `clearModuleOverride` removes only that module, bumps the version and leaves other modules intact.
7. A saved `override` is replaced wholesale on the next save for that module (not merged server-side).

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npm test -- api/content-core.test.ts` → FAIL.

- [ ] **Step 3: Implement the core**

Validate `request.override` with `moduleOverrideSchema` before touching the store. Compare `baseVersion` to `doc.version`; on mismatch throw `ContentConflictError`. On a `ContentStoreConflictError` from `write`, re-read once and retry; a second failure throws `ContentConflictError` built from the freshly read doc. Always bump `version` and set `updatedAtISO` to `new Date().toISOString()`.

- [ ] **Step 4: Run the test**

Run: `npm test -- api/content-core.test.ts` → PASS.

---

### Task 6: Vercel function and Blob adapter

**Files:**
- Create: `api/content-store-blob.ts`, `api/content.ts`, `api/tsconfig.json`
- Modify: `package.json` (root: `@vercel/blob` dependency, `@vercel/node` + `@types/node` dev dependencies, `typecheck` script)

**Interfaces:**
- Consumes: everything from Task 5
- Produces: default Vercel handler `(req: VercelRequest, res: VercelResponse) => Promise<void>` and `createBlobContentStore(): ContentStore`

- [ ] **Step 1: Install function dependencies**

Run: `npm install @vercel/blob && npm install -D @vercel/node @types/node`
Expected: root `package.json` updated.

- [ ] **Step 2: Create `api/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "esModuleInterop": true,
    "types": ["node"]
  },
  "include": ["**/*.ts"]
}
```

Add `"typecheck:api": "tsc -p api/tsconfig.json --noEmit"` and append `&& npm run typecheck:api` to the root `typecheck` script.

- [ ] **Step 3: Implement the Blob store**

`content/<track>.json`, private access, consistent reads:

```ts
const result = await get(path, { access: 'private', useCache: false });
// null → return null; else parse the stream text with trackContentDocSchema
```

Write with `put(path, JSON.stringify(doc), { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60, ifMatch: etag ?? undefined })`. Map `BlobPreconditionFailedError` to `ContentStoreConflictError`; map a missing blob on read to `null`. Throw a descriptive error when neither OIDC nor `BLOB_READ_WRITE_TOKEN` is available.

- [ ] **Step 4: Implement the handler**

- Normalise `req.query`: `track` must be `NEET_UG`/`NEET_PG`; `module` is optional.
- Methods: `GET` → index or module; `POST` → `saveOverrideRequestSchema.parse(typeof req.body === 'string' ? JSON.parse(req.body) : req.body)` (Vercel Node parses JSON bodies) then `writeModuleOverride`; `DELETE` → `clearModuleOverride`. Anything else: 405.
- Reject a present `Origin` whose host differs from `req.headers.host` (403).
- Reject a JSON body larger than 700 000 bytes (413).
- Rate limit: 30 writes per minute per `x-forwarded-for` per instance (429).
- Add `Cache-Control: no-store`; include `requestId` (`crypto.randomUUID()`); map `ContentConflictError` → 409 with `{ version, updatedAtISO }` in `error.details`, `ContentValidationError` → 422, unknown → 500.

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck` → PASS (client + server + api).

---

### Task 7: Local dev content API

**Files:**
- Create: `client/dev/content-file-store.ts`, `client/dev/content-api.ts`
- Test: `client/dev/content-file-store.test.ts`
- Modify: `client/vite.config.ts`, `client/tsconfig.node.json`

**Interfaces:**
- Consumes: `ContentStore`, core functions, schemas
- Produces: `createFileContentStore(directory: string): ContentStore`, `contentApiPlugin(options: { directory: string }): Plugin`

- [ ] **Step 1: Write the failing file-store test**

Use a temp directory under `os.tmpdir()`. Assert: read of a missing file returns `null`; write then read round-trips with a non-null `etag`; writing with a stale etag throws `ContentStoreConflictError`; five sequential read-modify-write cycles end with a parsable doc at version 5; the directory is created automatically.

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npm test -- client/dev/content-file-store.test.ts` → FAIL.

- [ ] **Step 3: Implement the file store**

`<directory>/content/<track>.json`, atomic write (temp file + rename), etag = SHA-1 of the file text, a promise chain to serialise writes.

- [ ] **Step 4: Implement the Vite plugin and wire it**

`contentApiPlugin` registers `server.middlewares.use('/api/content', handler)` for GET/POST/DELETE using `createFileContentStore(fileURLToPath(new URL('./.data', import.meta.url)))` and the same envelope/status mapping as the function. The config is ESM, so use `import.meta.url`, not `__dirname`. Add the plugin to `plugins` only when `isDev`. Extend the existing `/api` proxy with:

```ts
bypass: (req) => (req.url?.startsWith('/api/content') ? req.url : undefined),
```

and add `"dev"` to `client/tsconfig.node.json`'s `include`.

- [ ] **Step 5: Verify over HTTP**

Run: `npm run dev:client` in the background, then:

```powershell
Invoke-RestMethod 'http://localhost:5173/api/content?track=NEET_PG'
Invoke-RestMethod 'http://localhost:5173/api/content' -Method Post -ContentType 'application/json' -Body '{"track":"NEET_PG","moduleId":"pg-mod-20-hepatitis-b-pregnancy","baseVersion":0,"override":{"tagline":"Edited locally"}}'
Invoke-RestMethod 'http://localhost:5173/api/content?track=NEET_PG&module=pg-mod-20-hepatitis-b-pregnancy'
```

Expected: index `version: 0`; save returns `version: 1`; the module GET returns the tagline; `client/.data/content/NEET_PG.json` exists. Also test a stale save (`baseVersion: 0` again) → 409.

- [ ] **Step 6: Run the test and typecheck**

Run: `npm test -- client/dev/content-file-store.test.ts` → PASS.
Run: `npm run typecheck` → PASS.

---

### Task 8: Edit mode, edit store, drafts

**Files:**
- Create: `client/src/lib/editMode.ts`, `client/src/store/useContentEditStore.ts`, `client/src/lib/editDraftCache.ts`
- Test: `client/src/store/useContentEditStore.test.ts`, `client/src/lib/editMode.test.ts`, `client/src/lib/editDraftCache.test.ts`

**Interfaces:**
- Produces:
  - `isEditUnlocked(): boolean`, `unlockEditMode(): void`, `lockEditMode(): void`, `consumeEditParam(): boolean`
  - `useContentEditStore` with `{ moduleId, baseVersion, draft, baseline, status, error, begin, setAt, resetDraft, discard, setSaving, setSaved, setError, end }`
  - `selectIsDirty(state): boolean`
  - `saveDraft(moduleId, draft)`, `readDraft(moduleId)`, `clearDraft(moduleId)`
- Status type: `'idle' | 'saving' | 'saved' | 'error'`

- [ ] **Step 1: Write the failing store test**

Assert: `begin('m', 0, null)` → `draft {}`, not dirty; `setAt(['notes','s1','heading'], 'X')` → dirty and deep-equal `{ notes: { s1: { heading: 'X' } } }`; `setAt(['notes','s1','bullets',1], 'B')` creates a sparse array of the right length; `resetDraft()` → not dirty; `discard()` restores the baseline draft; `setSaved(draft, 3)` → baseline updated, `baseVersion 3`, not dirty; `end()` clears the module.

- [ ] **Step 2: Write the failing edit-mode and draft tests**

`editMode.test.ts`: stub `localStorage` and `window.location`/`window.history`; `?edit=1` unlocks and strips the param; `?edit=0` does not; locked state returns false.

`editDraftCache.test.ts`: round-trip a valid draft; invalid shape returns `null`; `clearDraft` removes it.

- [ ] **Step 3: Run the tests and confirm they fail**

Run: `npm test -- client/src/store/useContentEditStore.test.ts client/src/lib/editMode.test.ts client/src/lib/editDraftCache.test.ts` → FAIL.

- [ ] **Step 4: Implement the three modules**

Deep-set immutably by path segments (string object keys, numeric array indexes). Read `localStorage` lazily inside each function (never at module load) so tests can stub it. Drafts are stored under `obgyn-content-draft:<moduleId>` and validated with `moduleOverrideSchema`. `consumeEditParam` reads `globalThis.location.search` and calls `globalThis.history.replaceState` to remove `edit` from the URL.

- [ ] **Step 5: Run the tests and typecheck**

Run the three tests → PASS. `npm run typecheck` → PASS.

---

### Task 9: Hooks, editor shell, notes editing, first save

**Files:**
- Create: `client/src/api/useContentOverrides.ts`
- Create: `client/src/components/studio/editor/EditorContext.tsx`, `EditableField.tsx`, `NoteSectionEditor.tsx`
- Modify: `client/src/components/studio/ConceptNotes.tsx`, `client/src/components/studio/TrackModuleDirectoryPage.tsx`

**Interfaces:**
- Produces: `useContentIndex(track)` → `{ index: ContentIndex | null; isFetching: boolean }`; `useContentModule(track, moduleId | null)` → `{ override: ModuleOverride | null; version: number; updatedAtISO: string | null; isFetching: boolean }`
- Produces: `EditorProvider`, `useEditor()`, `EditableText`
- `useEditor()` returns `{ draft: ModuleOverride; setAt(path: ReadonlyArray<string | number>, value: unknown): void } | null`
- `EditableText` props: `{ label, value, onChange(value: string): void, multiline?: boolean, rows?: number, maxLength: number, className?: string }`

- [ ] **Step 1: Add the React Query hooks**

`useContentIndex` and `useContentModule` use the Task 3 cache as `initialData`, `staleTime` 15 000, `retry: 1`, and write every successful payload back to the cache in a `useEffect`. The index is fetched for the directory; the module is fetched only when `moduleId` is non-null.

- [ ] **Step 2: Build the editor shell**

`EditorProvider value={{ draft, setAt }}` wraps the tab canvas. `EditableText` renders an `<input>` or auto-growing `<textarea>` with the reading view's typography, `aria-label`, `maxLength` from the contract, and a subtle focus ring.

`NoteSectionEditor` reads `const override = draft.notes?.[section.id] ?? {}` and falls back to the curated section for every displayed value. Scalar fields write `setAt(['notes', id, field], value)`. Array fields (bullets, flow, pearls, `traps`, table head/rows) write the **whole next array** with `setAt(['notes', id, 'bullets'], next)` so no sparse arrays are created. It renders every editable note field: heading, intro, flow, bullets, pearls, `trap`, `traps`, table cells, code label/source.

- [ ] **Step 3: Branch the notes renderer**

In `ConceptNotes`, `NoteSection` calls `useEditor()`; when non-null it returns `<NoteSectionEditor section={section} index={index} theme={theme} />`. The reading branch is untouched.

- [ ] **Step 4: Wire the page**

- On mount: `consumeEditParam()`; keep `const [editUnlocked, setEditUnlocked] = useState(isEditUnlocked)`.
- Fetch `useContentModule(trackId, activeModule?.id ?? null)`; derive `displayedModule = applyModuleOverride(activeModule, override)` and pass it to the tabs (not to the editors).
- Render a small pencil button next to the module header only when `editUnlocked`; clicking it calls `begin(moduleId, version, override)`.
- While editing: wrap the tab canvas in `EditorProvider`, hide the simulator tab, and render a temporary bottom bar with `Save` and `Discard`. Save calls `saveModuleOverride`, then `setQueryData` for the module key, `writeModuleCache`, `clearDraft`, `setSaved`, and invalidates the index. On `ApiError` 409/500 show the store error message and keep the draft.
- `beforeunload` while dirty.

- [ ] **Step 5: Verify end to end locally**

Run `npm run dev:client`. Open `/track/pg?edit=1`, pick module 20, change a heading, Save, reload, confirm the heading persists and `client/.data/content/NEET_PG.json` contains it. Confirm the pencil is absent at `/track/pg` without `?edit=1` in a fresh profile. Confirm Save is disabled when clean. Typecheck passes.

---

### Task 10: Flashcard and MCQ editors

**Files:**
- Create: `client/src/components/studio/editor/FlashcardEditorList.tsx`, `McqEditorList.tsx`
- Modify: `client/src/components/studio/FlashcardDeck.tsx`, `client/src/components/studio/McqRail.tsx`

**Interfaces:**
- Consumes: `useEditor`, `EditableText`
- Produces: `FlashcardEditorList({ module, theme })`, `McqEditorList({ module, theme })`

- [ ] **Step 1: Implement the flashcard editor**

A stacked list of every curated card: number, front textarea, back textarea, live `n/600` counter, and an amber warning above 160 characters on the back. Values fall back to the curated card; each field writes the whole string with `setAt(['flashcards', card.id, 'front' | 'back'], value)`.

- [ ] **Step 2: Implement the MCQ editor**

Per question: stem textarea, four labelled option textareas (A–D), a radio group for the answer, explanation textarea. Values fall back to the curated MCQ. Options write the whole 4-tuple with `setAt(['mcqs', mcq.id, 'options'], next)`; `answerIndex` writes a number.

- [ ] **Step 3: Branch both components**

At the top of `FlashcardDeck` and `McqRail`: `const editor = useEditor(); if (editor) return <…EditorList module={module} theme={theme} />;` (keep the MCQ `variant` prop accepted but unused in edit mode).

- [ ] **Step 4: Verify**

With edit mode on: change a card back, an MCQ option and the answer key; Save; reload; confirm the reading deck shows the new text and the drill marks the new answer. Confirm 390 px has no horizontal overflow and the card back warning appears past 160 characters.

---

### Task 11: Details editor, save bar, revert, guards

**Files:**
- Create: `client/src/components/studio/editor/ModuleDetailsEditor.tsx`, `ModuleSaveBar.tsx`, `client/src/hooks/useUnsavedChangesGuard.ts`
- Modify: `client/src/components/studio/TrackModuleDirectoryPage.tsx`

**Interfaces:**
- `ModuleDetailsEditor({ module })` reads the draft; fields: title, shortTitle, summary, tagline, weightage, sourceTag
- `ModuleSaveBar({ dirty, status, error, onSave, onDiscard, onRevert, onExit })`
- `useUnsavedChangesGuard(dirty: boolean): void`

- [ ] **Step 1: Implement the details panel**

`ModuleDetailsEditor` renders title, shortTitle, summary, tagline, weightage and sourceTag from the draft, each through `EditableText` at `['title']`, `['shortTitle']`, etc. It sits above the tab switcher only while editing.

- [ ] **Step 2: Implement the save bar**

Sticky above `env(safe-area-inset-bottom)` and the module footer, `role="status"` region. Props exactly `{ dirty, status, error, onSave, onDiscard, onRevert, onExit }`. States: idle (`Unsaved changes` / clean), saving (spinner, buttons disabled), saved ("Saved just now", check, fades after 4 s), error (message + Retry). `Revert to original` asks for confirmation. `Exit edit mode` is always present.

- [ ] **Step 3: Wire revert**

Revert calls `revertModuleOverride(track, moduleId)`, sets the module query data to `override: null`, clears the draft cache, invalidates the index and exits edit mode. Replace the temporary bar from Task 9 with `ModuleSaveBar`.

- [ ] **Step 4: Wire the dirty guard**

`useUnsavedChangesGuard(dirty)` adds `beforeunload` while dirty. Wrap `goToModule`, `backToModules` and the edit-mode exit control with a confirm when dirty. Add draft autosave on a 500 ms debounce and a "Restore unsaved draft?" prompt when a cached draft differs from the saved override.

- [ ] **Step 5: Handle save outcomes explicitly**

- 409: "This module changed on another device. Reload the module, then re-apply your edits." Keep the draft and set status `error`.
- Network/500: retry message; draft kept.
- Success: clear the draft cache, update caches, invalidate the index.

- [ ] **Step 6: Verify**

Test discard, exit-with-changes, refresh-with-draft (restore prompt), revert (confirm → curated text returns), a forced 500 (stop the dev server mid-save → retry), and a conflict (two tabs).

---

### Task 12: Directory index merge

**Files:**
- Modify: `client/src/components/studio/TrackModuleDirectoryPage.tsx`

**Interfaces:**
- Consumes: `applyIndexEntry`, `useContentIndex`

- [ ] **Step 1: Merge the index into the module list**

`const mergedModules = modules.map((module) => applyIndexEntry(module, index?.modules[module.id]))` and use it for the list, search filtering, counts and `activeModule` lookup. Keep the curated list as the offline fallback.

- [ ] **Step 2: Verify**

Edit a module title/tagline/summary, save, return to the directory: the card shows the new text and the updated date, and search finds the module by the edited title. Reload: it persists. A fresh browser profile sees it too.

---

### Task 13: Full verification and documentation

**Files:**
- Modify: `README.md` (deployment + doctor instructions), `docs/ARCHITECTURE.md` (one paragraph)
- No new source files expected

- [ ] **Step 1: Run the full local suite**

Run: `npm run typecheck` → PASS (client, server, api).
Run: `npm test` → all suites PASS.
Run: `npm run build:client` → PASS.

- [ ] **Step 2: Responsive and theme QA**

At 1440, 768 and 390 px, light and dark: edit mode for a module with a wide table and a long summary. Check zero horizontal overflow (`document.scrollingElement.scrollWidth === clientWidth`), the save bar fully visible, inputs wrapping, tables scrolling inside their frame, the 232 px card unchanged, and no console errors.

- [ ] **Step 3: Failure-mode QA (Review Focus)**

- Stop the dev server, type, press Save → error state with a working retry and the draft intact.
- Two tabs: save in A, save in B → B gets the conflict message and keeps its draft.
- Curated module with an override for a removed section id → renders normally (covered by Task 2's test; confirm in the UI by temporarily adding a bogus key to the JSON).
- Open `?edit=1`, change text, press Discard → exact curated text returns with nothing written.
- Fresh profile without `?edit=1` → no pencil, no edit mode, content still shows saved edits.

- [ ] **Step 4: Document**

README: the one-time Vercel Blob (private) setup, the `?edit=1` link for the doctor, Save/Discard/Revert, and the open-endpoint warning. ARCHITECTURE: a short paragraph on the override layer and its merge order.

- [ ] **Step 5: Final checks**

Re-run `npm run typecheck`, `npm test`, `npm run build:client`. Report the local file paths and leave the tree uncommitted.
