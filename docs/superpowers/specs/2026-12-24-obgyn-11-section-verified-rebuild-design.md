# OB-GYN 11-Section Verified Rebuild Design

## Intent

Convert all 40 existing OB-GYN revision modules from the 15-section rebuilt format into the user's exact 11-section sequence, with genuinely verified source notes, more flowcharts/diagrams, professional presentation, and no emoji.

## Goals

- All 40 TXT modules use exactly 11 top-level sections in the image sequence.
- Every module preserves existing clinical content while folding classification into Diagnosis and complications/prognosis/follow-up/revision into Management.
- Each module includes at least 4 ASCII diagrams/flowcharts (at least 2 in Management Flowchart).
- Each module has an Evidence verification record that only lists sources actually fetched and clearly states pending items.
- No emoji or pictographic symbols anywhere.
- Provide a restrained, professional colour HTML companion generated from the TXT files, with CSS colour highlighting for `[RED FLAG]`, `[CAUTION]`, `[FIRST-LINE]`, `[HIGH-YIELD]`, and evidence labels.

## Non-goals

- Do not invent or fabricate citations, doses, guideline versions or epidemiological figures.
- Do not claim clinician sign-off or independent verification of sources that were not actually fetched.
- Do not replace or modify original user PDFs/source files.

## Constraints

- Primary deliverables remain standalone UTF-8 TXT in `FINAL_MODULES/`.
- HTML companion goes in `FINAL_MODULES_HTML/` and is generated from TXT via a deterministic script.
- Required headings: `01. Topic / Clinical Overview`, `02. Definition`, `03. Incidence`, `04. Prevalence`, `05. Risk Factors`, `06. Pathophysiology`, `07. Clinical Features`, `08. Diagnosis`, `09. Laboratory Investigations`, `10. Management`, `11. Management Flowchart`.

## Approaches considered

1. TXT-only with text labels: clean and compatible, but no actual colour.
2. TXT + generated HTML companion: preserves compatibility and adds restrained professional colour without emoji. **Selected.**
3. HTML-only: less compatible with the existing TXT delivery requirement.

## Verification policy

Subagents perform targeted live web verification against official sources and record only sources actually fetched. Items that remain unverified are explicitly marked pending. The 30-item audit continues to distinguish automated structural checks from live verification/clinician sign-off.
