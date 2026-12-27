# Final 40-Module QA Checklist

Scope: Modules 01-40 (PG Clinical Vault). Source TXT files in `FINAL_MODULES/` stay untouched; student-facing cleanup is applied in the parser/build pipeline and verified on the rendered app. Last updated: 2026-12-27.

## Pipeline / content
- [x] Fix wrapped-row table parsing and fill non-applicable cells (em dash) - 15 table row-count corrections, 0 empty cells
- [x] Repair misaligned M31 STOP/CONTINUE table
- [x] Recognise A-Z lettered subheadings (K/L/M headings)
- [x] Strip all editorial bracket tags and leftover label-key/rebuild-note meta
- [x] Remove "Author-added practice items / pending verification" meta
- [x] Remove source-limitation meta text; preserve clinical facts; use canonical "Not established in the reviewed sources." only where a section has no data (Module 19 Incidence only)
- [x] Regenerate all 40 JSON modules and re-run structural audit (0 empty/ragged cells, 0 broken decimals)
- [x] Split long paragraphs at sentence boundaries (0 paragraphs >6 sentences or 700 chars); convert one long semicolon list to bullets
- [x] Clean "in notes" / "note-level" wording and duplicated phrases in generated text

## 11-Point sequence + flowcharts
- [x] Restore Section 11 Management Flowchart for all 40 modules
- [x] Render clean top-down visual flowcharts (no ASCII), navy start / teal assess / amber decision / green endpoint / red emergency
- [x] Verify flowcharts against Section 10 content; at least 1 per module (numeric consistency check reviewed; clinician branch review still pending)

## UI / responsive
- [x] Overview audit script false positives fixed; `MODULE_OVERVIEW_AUDIT.md` generated
- [x] Tables readable on mobile (controlled horizontal scroll, wrapping, no empty cells)
- [x] Check all 40 routes at 360, 375, 390, 430, 768, 1024, 1440 px (280/280 pass)
- [x] No console/network errors, overflow, clipped content, broken navigation (nav anchors tested on every module at 390 and 1440; tabs switched and returned on every module)
- [x] Mobile fixes: long-word wrapping, flowchart legend 11 px, compact overview spacing

## Quality gates + report
- [x] Tests (140/140), typecheck (client/server/API), build pass
- [x] Final audit report with required columns + totals + remaining manual-review items (`FINAL_MODULE_QA_AUDIT.md`)
- [x] Commit intended changes only (exclude backup/start_dev.bat) - committed on `main`

## Module verification progress (01-40)

| Module | Content rebuilt | Tables clean | 11 sections + flowchart | Mobile checked | Status |
|---|---|---|---|---|---|
| 01 | [x] | [x] (13 tables) | [x] (17 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 02 | [x] | [x] (5 tables) | [x] (10 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 03 | [x] | [x] (9 tables) | [x] (13 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 04 | [x] | [x] (14 tables) | [x] (10 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 05 | [x] | [x] (9 tables) | [x] (10 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 06 | [x] | [x] (7 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 07 | [x] | [x] (9 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 08 | [x] | [x] (18 tables) | [x] (10 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 09 | [x] | [x] (9 tables) | [x] (12 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 10 | [x] | [x] (10 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 11 | [x] | [x] (9 tables) | [x] (7 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 12 | [x] | [x] (9 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 13 | [x] | [x] (7 tables) | [x] (10 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 14 | [x] | [x] (6 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 15 | [x] | [x] (8 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 16 | [x] | [x] (10 tables) | [x] (10 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 17 | [x] | [x] (10 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 18 | [x] | [x] (9 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 19 | [x] | [x] (8 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 20 | [x] | [x] (9 tables) | [x] (11 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 21 | [x] | [x] (12 tables) | [x] (11 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 22 | [x] | [x] (14 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 23 | [x] | [x] (9 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 24 | [x] | [x] (7 tables) | [x] (7 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 25 | [x] | [x] (7 tables) | [x] (14 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 26 | [x] | [x] (5 tables) | [x] (10 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 27 | [x] | [x] (4 tables) | [x] (6 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 28 | [x] | [x] (7 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 29 | [x] | [x] (10 tables) | [x] (7 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 30 | [x] | [x] (9 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 31 | [x] | [x] (7 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 32 | [x] | [x] (7 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 33 | [x] | [x] (2 tables) | [x] (11 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 34 | [x] | [x] (3 tables) | [x] (9 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 35 | [x] | [x] (2 tables) | [x] (7 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 36 | [x] | [x] (6 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 37 | [x] | [x] (7 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 38 | [x] | [x] (5 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 39 | [x] | [x] (7 tables) | [x] (8 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |
| 40 | [x] | [x] (6 tables) | [x] (6 nodes) | [x] (7 widths) | Automated QA complete; clinical sign-off pending |

**Manual clinical sign-off:** pending for all 40 modules (see `docs/SOURCE_VERIFICATION_LOG.md`).
