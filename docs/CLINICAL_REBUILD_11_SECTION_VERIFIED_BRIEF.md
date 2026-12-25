# OB-GYN 11-SECTION VERIFIED REBUILD BRIEF (Subagent Instructions)

You are rebuilding assigned OB-GYN clinical revision modules from the existing 15-section rebuilt corpus into a **verified, 11-section professional TXT format**.

## Workspace and paths

- Project root: `D:\Conceptual-OBGYN`
- Existing 15-section module (use as the primary content source): `FINAL_MODULES/Module_NN_<Title>_Clinical_Revision.txt`
- Original corpus extraction (use for cross-checking): `.work/source-dumps/NN_*.txt`
- Legacy backup (do not edit): `.work/legacy-15-section/`
- Output: overwrite the assigned `FINAL_MODULES/Module_NN_<Title>_Clinical_Revision.txt` files with the rebuilt 11-section version.
- Write your batch verification report to `.work/verification/batch_<NN-NN>.md`.
- Do not touch any other module files, manifests, scripts, or zip files.

## Non-negotiable formatting rules

1. Preserve each module's exact number and topic identity. Do not renumber or change the topic.
2. The document must start with:
   `MODULE NN — <Exact registry title>` (use the existing title exactly).
3. Use exactly these 11 top-level sections in this exact order and wording:

```
01. Topic / Clinical Overview
02. Definition
03. Incidence
04. Prevalence
05. Risk Factors
06. Pathophysiology
07. Clinical Features
08. Diagnosis
09. Laboratory Investigations
10. Management
11. Management Flowchart
```

4. Do not add any extra top-level numbered sections. Use clearly labelled subheadings inside the 11 sections (e.g. `10.4 Complications and prognosis`).
5. **Do not use any emoji or pictographic symbols.** Use professional plain text and ASCII diagrams only. Do not use Unicode bullets, checkmarks, warning symbols, coloured circles, or emoji. ASCII characters such as `+`, `-`, `|`, `v`, `>`, and `*` are preferred. Standard punctuation such as an em dash in the document title is acceptable.
6. Do not create sections titled exactly `Source Scope`, `Target Track`, or `References and Source Notes`.
7. Do not include AI meta-commentary, task commentary, or placeholder text.
8. Keep source/evidence labels inline: `[SOURCE NOTE]`, `[CURRENT GUIDELINE]`, `[RESEARCH EVIDENCE]`, `[CLINICAL EXPLANATION]`, `[UPDATE / CORRECTION]`.
9. Where the existing module has `[SOURCE NOTE]` facts, preserve them. Do not fabricate incidences, doses, guideline years, trial names, URLs, DOIs, or citations.

## Required content mapping from the 15-section version to the 11-section version

- **01. Topic / Clinical Overview** = old `01. TOPIC / INTRODUCTION` + concise exam orientation. Include:
  - a short professional `Visual and clinical label key` explaining labels used in the module: `[RED FLAG]`, `[CAUTION]`, `[FIRST-LINE]`, `[HIGH-YIELD]`, `[SOURCE NOTE]`, `[CURRENT GUIDELINE]`, `[RESEARCH EVIDENCE]`, `[CLINICAL EXPLANATION]`, `[UPDATE / CORRECTION]`;
  - `Evidence verification record` subsection listing only sources actually accessed during this pass (official title, year, exact URL, access date, what was checked), plus an explicit list of items that could not be independently verified. This subsection title is permitted.
- **02. Definition** = old `02. DEFINITION` (keep diagnostic definitions, thresholds, terminology, distinctions).
- **03. Incidence** = old `03. INCIDENCE`.
- **04. Prevalence** = old `04. PREVALENCE`.
- **05. Risk Factors** = old `05. RISK FACTORS`.
- **06. Pathophysiology** = old `06. PATHOPHYSIOLOGY`. Add at least one clear ASCII mechanism/pathogenesis diagram where it aids understanding.
- **07. Clinical Features** = old `08. CLINICAL FEATURES` (symptoms, signs, typical/atypical/emergency presentations). You may include a clinical pattern/red-flag diagram here.
- **08. Diagnosis** = old `09. DIAGNOSIS` + the complete old `07. CLASSIFICATION / TYPES / GRADING / STAGING` content as a clearly labelled subheading (for example `08.x Classification, grading and staging`). Preserve every classification table, criterion, cutoff and version/year. Include a diagnostic algorithm/flow diagram.
- **09. Laboratory Investigations** = old `10. LABORATORY / INVESTIGATIONS`. Preserve all investigation tables, reference thresholds, interpretation and limitations. Add an investigation pathway/diagram where useful.
- **10. Management** = old `11. MANAGEMENT` + old `13. COMPLICATIONS AND PROGNOSIS` + old `14. FOLLOW-UP AND COUNSELLING` + old `15. HIGH-YIELD REVISION` as clearly labelled subsections. Preserve all drug doses/routes/frequencies, monitoring, contraindications, escalation, procedures, complications, prognosis, follow-up, counselling, golden rules, examiner traps, rapid-recall Q&A and MCQs. You may reorganise them but must not drop useful content.
- **11. Management Flowchart** = old `12. MANAGEMENT FLOWCHART`, expanded where useful. Include **at least two distinct ASCII management/decision pathways** for every module (diagnosis-to-treatment, risk stratification, treatment selection, emergency escalation, obstetric decision, follow-up, or equivalent relevant pathways). Every flowchart must:
  - use readable ASCII box-and-connector artwork (`+---+`, `|`, `-->`, `v`);
  - include explicit decision nodes with `YES` / `NO` branches or clearly labelled categorical branches;
  - distinguish urgent/emergency escalation, first-line vs alternatives, and follow-up where applicable;
  - be clinically consistent with Section 10.

## Additional visual/diagram requirements

- Each module must contain **at least 4 distinct ASCII diagrams/flowcharts in total** across the document, including the at least 2 required in Section 11.
- Suitable diagram types: pathophysiology cascade, risk-stratification tree, diagnostic algorithm, investigation sequence, drug-choice matrix, timeline, staging umbrella, management ladder, emergency response pathway, follow-up schedule.
- Diagrams must be neat, aligned, professional and readable in a plain-text file. Do not use emoji or decorative symbols.
- Use `[RED FLAG]`, `[CAUTION]`, `[FIRST-LINE]`, `[HIGH-YIELD]` labels selectively in clinical text to support professional colour highlighting in the HTML edition.

## Source verification rules (mandatory)

You must make a genuine attempt to verify the module's key update-sensitive content against official sources using the available web search/fetch tools.

1. Prioritise Level 1 official guidelines and sources: RCOG, ACOG, SMFM, FIGO, WHO, NICE, BHIVA, ESGO, ESHRE, ISUOG, SOGC, CDC, NIH, NCBI Bookshelf/StatPearls/Endotext, and official journal/guideline publications.
2. For each module, verify at least the following where relevant:
   - current guideline title, edition/year and publication status;
   - key diagnostic thresholds and classification/staging versions;
   - at least 2 high-yield drug doses/routes/frequencies (if the module includes drug therapy);
   - key epidemiological figures only where an official source provides them.
3. You may only write that a source was accessed if `webfetch` (or equivalent web fetch) actually returned the source content in this session. Do not claim access to a PDF, page, or guideline you did not actually access.
4. Record exact URLs you actually accessed in the `Evidence verification record` subsection and in your batch report. If a page could not be fetched or a guideline is paywalled/unavailable, say so explicitly and leave the item pending. Do not fabricate a URL, DOI, citation, dose, or statistic.
5. If verification finds a material discrepancy with the existing module, correct it and label the correction `[UPDATE / CORRECTION]` with the official source name/year and URL you accessed. If no material discrepancy is found, use `[CURRENT GUIDELINE]` only for facts you actually checked.
6. If you cannot verify a module at all, state that clearly in the `Evidence verification record` and batch report. Do not mark it as verified.
7. Do not use Wikipedia, blogs, social media, or AI summaries. Do not cite a source you did not access.

## Content quality rules

- Preserve all useful existing content from the 15-section module: every numerical cutoff, dose, route, frequency, duration, classification, staging criterion, table, golden rule, examiner trap, flashcard, MCQ, and clinical caveat.
- Expand explanations only where needed for clarity or to integrate the 11-section structure; label added established medical explanation `[CLINICAL EXPLANATION]`.
- Distinguish incidence from prevalence; screening from confirmatory tests; maternal vs fetal/neonatal issues; international vs Indian statistics where present; old vs current guidelines; mandatory vs conditional recommendations.
- Use structured tables and clear headings; keep a professional clinical textbook tone.
- Keep the document comprehensive (target similar or greater depth than the 15-section version; never a brief summary).

## Batch completion checks before saving

- Reopen each finished file and verify all 11 exact headings exist in order.
- Verify no prohibited top-level titles and no emoji/pictographic symbols.
- Verify at least 4 ASCII diagrams and at least 2 pathways in Section 11.
- Verify the `Evidence verification record` exists and distinguishes verified vs pending items truthfully.
- Verify all key source numbers/doses/tables/traps/rapid-recall content are still present.
- Write your batch report to `.work/verification/batch_<NN-NN>.md` with: module numbers, filenames, word counts, diagram counts, official sources actually accessed (with URLs), corrections made, and unresolved verification gaps.

Return a concise summary listing module numbers, filenames, approximate word counts, diagrams per module, sources actually accessed, and any verification gaps.
