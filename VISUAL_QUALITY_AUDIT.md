# Visual Quality Audit — Native Tables & Clinical Flowcharts (all 40 modules)

> Superseded on 2026-12-26: all flowchart/diagram cards were removed from the student-facing app at owner request. See `MODULE_DIAGRAM_REMOVAL_AUDIT.md`. The table verification findings below remain valid.


Date: 2026-12-26 · App: local dev server `http://localhost:5174` (client) + `http://localhost:5000` (API, in-memory seed mode)
Scope: professional native tables and simple clinical flowcharts inside the single **Visual Concept Notes** section only. No separate 11-Point Clinical Text tab; `FINAL_MODULES/*.txt` sources untouched.

## What was repaired

### Tables (`ClinicalTable`, parser pipeline)
- 324 native semantic HTML tables generated from the verified module texts (321 source box tables + Module 33 §10.16 table previously missed for lacking a bottom border + 2 Markdown tables in Module 12).
- ASCII box borders/artifacts are stripped in `scripts/build-app-module-content.mjs` before JSON generation — not hidden by CSS. Final JSON audit: 0 `pre` blocks, 0 border-artifact `<pre>`s, 0 empty tables, 0 malformed tables.
- Styling: navy `#203B5E` sticky header with white text and teal `#138F83` underline, soft alternate rows `#F5F8FC`, border `#E4EAF0`, body text `#263445`, horizontal scrolling on narrow screens.
- Browser audit confirmed every rendered table header computes to `rgb(32, 59, 94)` background with `rgb(255,255,255)` text, and every table wrapper scrolls horizontally.
- 9 tables contain empty cells (Modules 01, 02, 03, 04, 16, 27, 28, 30, 31). Spot-checks against the source TXT (M1 placental column, M16 “7 days” row, M30 SGLT2 row) confirm these blanks exist in the finalized source text — they are wrapped-row continuations, not parser data loss.

### Flowcharts (`FlowchartDiagram`, parser pipeline)
- 227 labeled diagrams parsed into node/edge graphs (2,300 nodes / 2,056 edges). 225 render as clean top-down vertical decision trees; 2 are demoted to a collapsible “Source pathway” text view (see Remaining defects).
- Parser fixes in this pass: multi-line/side-by-side bracket boxes bounded per column; box detection accepts T-junction top borders with left-border validation; connector following now tracks each branch pipe row-by-row through fork bars (with ±2-column alignment tolerance) instead of scanning a fixed band; YES/NO labels attach to the nearest branch column; duplicate edges removed (0 duplicates); edge labels restricted to `YES`/`NO` (0 other labels); standalone YES/NO rows carried through; nodes carry source `order` so multi-root graphs render in reading order rather than extraction order.
- Renderer: colored START / DECISION (amber card with diamond marker + legend) / ASSESS / ESCALATE / ENDPOINT badges, YES (green) / NO (rose) chips, full-width wrapped text (no clipped or overlapping boxes), capped branch indentation, “↳ Branch from …” dividers on alternative branches, and a single useful control — **Source text** toggle to view the original ASCII.
- Two owner-requested header lines were also removed from every module: the “FINALIZED by owner decision … Verified … · N flowcharts” status strip in Visual Concept Notes, and the source-attribution (`sourceTag`) line in the module overview meta row (and its duplicate on flashcard backs). The underlying data field remains for editor/vault metadata only.

## Verification evidence

- Generator: `modules 40; diagrams 227; graphs with >=3 nodes & >=2 edges 227`
- JSON audit (`.work/audit-json.cjs`): 40 files, 324 tables, 227 diagrams, 0 preBlocks, 0 borderPres, 0 emptyTables, 0 issues. Column histogram: 2-col ×150, 3-col ×131, 4-col ×35, 5-col ×7, 6-col ×1.
- Diagram audit (`.work/audit-diagrams.cjs`): 227 diagrams, 2 flagged poor (demoted, below), 0 tiny.
- Table reconciliation (`.work/compare-tables.cjs`): 321 source box tables counted; the +3 difference is fully explained (Module 12 ×2 Markdown tables, Module 33 ×1 header-separator-only table).
- Project tests: **96/96 passed** (13 files). Typecheck: client + server + api clean. Production build: client (2376 modules) + server clean (pre-existing >900 kB chunk-size warning only).
- Browser audit (headless Chrome via CDP, `.work/browser-audit.mjs`, report in `.work/browser-audit-report.json`):
  - All 40 modules loaded in Visual Concept Notes at desktop (1440×1000) and mobile (390×844) viewports.
  - Every module shows the exact 11-section navigation (01–11) and tabs `Visual Concept Notes` + `Flashcards & Rapid MCQs` (PG track has no simulator tab) — no duplicate clinical tab.
  - 0 console errors, 0 failed network requests (after starting the local API on :5000; earlier 500s were the API being down).
  - 0 horizontal page overflow and 0 figure overflow at both viewports; 0 ASCII box-border artifacts in rendered text.
  - Highlighted modules 16, 17, 21, 23, 25, 26, 27, 29, 39 (plus 30 for the demoted pathway) were screenshot-inspected; all 40 were DOM-audited.
- Screenshots: `docs/screenshots/visual-audit/` — `module-{16,17,21,23,25,26,27,29,30,39}-table.png`, matching `-flowchart.png`, plus `module-16-top.png` / `module-25-top.png` showing the cleaned module header.

## Remaining defects (honest list — not fixed in this pass)

1. **2 demoted pathways render as collapsed source text, not charts** (content preserved, no clinical loss):
   - Module 30 §11 Pathway B — Delivery timing, mode and anticoagulation (adjacent bracket boxes with inline `|` separators defeat clean extraction).
   - Module 31 §11 Pathway B — Medication reconciliation in pregnancy/breastfeeding (STOP/CONTINUE columns share lines with the fork bar).
2. **Long charts:** 159 of 227 graphs have more than 8 nodes (max 18). These are faithful to the source pathways, which are genuinely multi-step; consumption is a long scroll rather than a 4–8-node glance. Condensing would require editorial rewriting of clinical pathways, out of scope here.
3. **Multi-root linearization:** 119 graphs have more than one root (source diagrams with parallel columns). They render sequentially in source order with “Branch from …” dividers, but a second component can re-appear as another grey START pill mid-chart (visible in e.g. Module 39 HPG-axis and Module 30 ESC screenshots). Readable, but not a single-entry algorithm.
4. **No decision diamond:** 30 graphs contain no `?`/YES-NO decision node (classification matrices, sequences, checklists) and render as step ladders — correct for their content, but they lack a decision point.
5. **Inline branch text:** 79 graphs have node text that embeds a branch instruction (e.g. “…? YES → …”) inside a single node, because the source draws the branch inside the box. Text is preserved verbatim; no information is lost, but those nodes are denser than ideal.
6. **Clinical sign-off caveat unchanged:** modules carry the owner-decision finalization of 2026-12-25 with documented source-verification caveats. This visual pass did not independently re-verify clinical thresholds/doses, and no new thresholds, doses or branches were invented.

## Verdict

Tables: complete and verified across all 40 modules. Flowcharts: 225/227 render as clean, readable, non-overlapping vertical algorithms verified in a real browser at desktop and mobile widths; the 2 demoted pathways and the long/multi-root charts above are documented limitations, not silent failures. No module was left unchecked.
