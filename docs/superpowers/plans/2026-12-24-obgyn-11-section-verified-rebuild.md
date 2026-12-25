# OB-GYN 11-Section Verified Rebuild Implementation Plan

> **Execution note (2026-12-25):** The 10-batch subagent route was attempted but subagents were unavailable because the free usage limit was reached; no subagent changed any file. The same brief was executed in-session with a deterministic transformer (`scripts/rebuild-11-section.mjs`) plus targeted diagrams, live source retrieval (`scripts/verify-sources.mjs`) and audit/HTML generation scripts. All 40 modules were rebuilt; clinical review and full-text line-by-line verification remain pending, so no module is marked FINALIZED.

**Goal:** Rebuild all 40 OB-GYN TXT modules into the 11-section verified format and generate a restrained colour HTML companion.

**Architecture:** The deterministic transformer remaps the validated 15-section modules (backed up in `.work/legacy-15-section/`) into the 11-section sequence, adds the label key and per-module evidence verification records, and inserts the extra diagrams required for Modules 37, 39 and 40. `scripts/build-final-library.mjs` validates structure and writes manifests; `scripts/run-quality-audit.mjs` runs the 30-item audit; `scripts/generate-html-library.mjs` renders the HTML companion.

**Tech Stack:** Node.js ESM scripts, plain UTF-8 TXT, self-contained HTML/CSS.

**Spec:** `docs/superpowers/specs/2026-12-24-obgyn-11-section-verified-rebuild-design.md`

## Global Constraints

- Exact 11 headings in order.
- No emoji or pictographic symbols.
- At least 4 ASCII diagrams/flowcharts per module, including at least 2 in Section 11.
- Evidence verification record only lists sources actually fetched; pending items explicitly stated.
- Preserve clinical facts, doses, cutoffs, tables, traps, rapid-recall material.
- Do not fabricate URLs, DOIs, citations, doses or statistics.

## Review Focus

- A source URL listed as verified but not actually fetched -> must be flagged.
- An 11-section file that drops old classification/complications/follow-up content.
- A flowchart with connectors but no decision branch or with unsafe logic.
- Emoji or Unicode decorative symbols leaking into TXT.
- HTML colour styling that makes text unreadable or breaks print layout.

---

### Task 1: Rebuild content for Modules 01-40

**Files:** `FINAL_MODULES/Module_01...` through `Module_40...`; `scripts/rebuild-11-section.mjs`; `.work/verification/evidence.json`; `docs/SOURCE_VERIFICATION_LOG.md`.

- [x] Attempt 10 batch subagents using the verified rebuild brief (blocked by free usage limit; no files touched).
- [x] Convert all 40 legacy modules deterministically into the 11-section sequence without dropping content.
- [x] Add extra ASCII diagrams to Modules 37, 39 and 40 so every module has at least 4 diagrams.
- [x] Retrieve official guideline pages and bibliographic records; write per-module evidence records listing only actually fetched sources and pending items.
- [x] Confirm no emoji/pictographic symbols in the TXT library.

### Task 2: Update build/validation/audit scripts for 11-section format

**Files:** `scripts/build-final-library.mjs`, `scripts/run-quality-audit.mjs`.

- [x] Update heading list and section checks to the 11-section sequence.
- [x] Add checks for no emoji, >=4 diagrams, >=2 Section-11 pathways, evidence verification record presence, and pending/verified status reporting.
- [x] Run `node scripts/build-final-library.mjs ...` and `node scripts/run-quality-audit.mjs` (40/40 structure verified; 40/40 pass 24/24 automated checks; 0 FINALIZED).

### Task 3: Generate professional colour HTML companion

**Files:** `scripts/generate-html-library.mjs`; `FINAL_MODULES_HTML/`.

- [x] Parse each 11-section TXT into styled HTML with restrained navy/teal/crimson/amber/green palette.
- [x] Style labelled badges and ASCII diagrams in monospace cards; include index page and print CSS.
- [x] Handle fenced code blocks and mixed prose/ASCII diagram paragraphs without breaking alignment.
- [x] Ensure no emoji in generated HTML and no external dependencies.

### Task 4: Final validation, archive, manifests, ZIP, commit and push

**Files:** Update `FINAL_MODULES/MODULE_*`, create `FINAL_MODULES_HTML.zip` / update `FINAL_MODULES.zip`.

- [x] Verify 40 TXT files, 11 headings, diagrams, no emoji, audit results.
- [x] Verify HTML files render and contain no broken placeholders.
- [x] Rebuild manifests and ZIPs.
- [ ] Commit and push to `origin/main` after fresh verification.
