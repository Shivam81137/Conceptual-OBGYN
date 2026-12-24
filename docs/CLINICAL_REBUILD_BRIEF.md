# CLINICAL MODULE REBUILD BRIEF (Subagent Instructions)

You are rebuilding one or more OB-GYN clinical revision modules from the project's existing structured clinical corpus into standalone UTF-8 TXT documents.

## Workspace and paths

- Project root: `D:\Conceptual-OBGYN`
- Source dumps (plain-text extraction of the existing clinical module data): `.work/source-dumps/`
  - Each dump contains the module title, summary, source tag, clinical note blocks (intro, bullets, flow, tables, golden rules, examiner traps), flashcards and MCQs.
  - Find the correct file by module number prefix, e.g. `20_Hepatitis_B_in_Pregnancy.txt`.
- Output directory: `FINAL_MODULES/`
  - Use the EXACT filename assigned in your task prompt.
- There are NO source PDFs in the workspace. The existing clinical corpus is the source foundation. Do not claim you inspected a PDF or a page that you did not actually access.

## Non-negotiable rules

1. Preserve the module number and exact module topic/title. Do not renumber or change the topic.
2. Preserve ALL useful existing content: every numerical cutoff, dose, route, frequency, duration, classification, staging criterion, table, golden rule, examiner trap, and clinically important caveat from the source dump.
3. You may reorganize, clarify, expand explanations, add logically necessary bridging text, and add established textbook clinical framing, but do NOT invent incidences, prevalence figures, drug doses, guideline numbers, publication years, trial names, URLs, DOIs or citations.
4. If a required section (e.g. Incidence or Prevalence) has no reliable figure in the source dump, write the section with what is known and explicitly state the data limitation. Never fabricate a statistic.
5. Source attribution: cite the module's existing source tag / issuing guideline inline in the relevant sections. Do NOT manufacture extra citations. Do not claim live web verification unless you actually performed it. In this corpus-derivation pass, use:
   - `[SOURCE NOTE]` for facts preserved from the existing module source dump.
   - `[CLINICAL EXPLANATION]` for added explanatory/organizational prose of established medical concepts.
   - `[UPDATE / CORRECTION]` only if you actually corrected an inconsistency against a source you accessed; otherwise do not use it.
   - `[CURRENT GUIDELINE]` / `[RESEARCH EVIDENCE]` only for attributions explicitly present in the source dump (e.g. "SOGC CPG No. 442 (2023)") and do not imply you independently re-verified the guideline in this pass.
6. Do NOT create sections titled exactly: `Source Scope`, `Target Track`, `References and Source Notes`.
7. Do not include meta-commentary about being an AI or about the task. Write the final clinical document directly.
8. Use clean plain text formatting: numbered headings exactly as specified below, readable paragraphs, simple ASCII tables (`+----+----+` or aligned pipe tables) and ASCII flowcharts (`+---+`, `-->`, `YES`/`NO` branches). Define abbreviations at first use. Use standard units.
9. Cover the ENTIRE breadth of the module topic, not just one condition, when the module spans several infections/conditions/stages. Do not omit source sub-topics or sub-conditions.
10. Include a complete 12. MANAGEMENT FLOWCHART section with at least one meaningful ASCII clinical decision pathway that is consistent with the management text (add separate pathways where the module genuinely needs them, e.g. diagnosis vs treatment vs obstetric decision). If the source dump provides a flow or Mermaid/code algorithm, preserve that logic and render it as an ASCII flowchart. Flowchart branches must be supported by the source content/established guidelines; do not create unsafe or contradictory branches.
11. Include all relevant source tables/classifications (preserved in full, with category definitions, cutoffs and management implications).
12. Integrate high-yield source golden rules, examiner traps, rapid recall flashcards and MCQs into the relevant sections and/or Section 15 (High-Yield Revision) so their exam value is retained.
13. Output MUST follow the exact 15-section sequence, with these exact headings:

```
01. TOPIC / INTRODUCTION
02. DEFINITION
03. INCIDENCE
04. PREVALENCE
05. RISK FACTORS
06. PATHOPHYSIOLOGY
07. CLASSIFICATION / TYPES / GRADING / STAGING
08. CLINICAL FEATURES
09. DIAGNOSIS
10. LABORATORY / INVESTIGATIONS
11. MANAGEMENT
12. MANAGEMENT FLOWCHART
13. COMPLICATIONS AND PROGNOSIS
14. FOLLOW-UP AND COUNSELLING
15. HIGH-YIELD REVISION
```

## Required content inside each section

- 01. TOPIC / INTRODUCTION: full topic name; clinical specialty and relevance; brief overview; why it matters in OB-GYN practice; main clinical objectives; important associations with pregnancy, labour, postpartum or gynaecological practice; state the evidence base/source tag and note that this pass is a corpus-derived rebuild with independent live guideline verification pending if that is the case.
- 02. DEFINITION: standard accepted definition; diagnostic definition; terminology; thresholds/time criteria; differences between similar conditions.
- 03. INCIDENCE: incidence data where reliable in source; population affected; age/pregnancy variation; geographical differences; data limits if absent. Distinguish incidence from prevalence.
- 04. PREVALENCE: overall and relevant-population prevalence where available; high-risk vs general; do not confuse with incidence; state data limits if absent.
- 05. RISK FACTORS: non-modifiable, modifiable, maternal, fetal/neonatal, genetic/familial, iatrogenic/treatment-related, protective factors where established; explain mechanisms.
- 06. PATHOPHYSIOLOGY: stepwise mechanism, anatomy/physiology/hormonal/cellular/molecular/genetic/inflammatory/vascular mechanisms, disease progression, links between risk factors, pathogenesis, findings and complications.
- 07. CLASSIFICATION / TYPES / GRADING / STAGING: complete recognised classifications with year/version where source gives it, full categories, distinguishing criteria, numerical cutoffs, clinical/management implications, comparison table(s). Never mix classification systems. If none exists, state that explicitly and give relevant clinical/obstetric or histopathological categories from source.
- 08. CLINICAL FEATURES: symptoms, signs, typical and atypical presentations, early/advanced features, maternal/fetal/neonatal features where relevant, emergency warning signs, differential presentation, why findings occur.
- 09. DIAGNOSIS: structured approach: clinical suspicion, history, examination, diagnostic criteria, confirmatory criteria, differential diagnosis, diagnostic pitfalls, urgent evaluation indications, diagnostic algorithm/approach. Distinguish screening from confirmatory tests.
- 10. LABORATORY / INVESTIGATIONS: organize when relevant into A Initial, B Specific laboratory, C Confirmatory, D Imaging, E Histopathology/Cytology, F Molecular/Genetic, G Fetal investigations, H Monitoring/follow-up. Explain why performed, indication, reference range/threshold where established, interpretation, diagnostic importance, limitations.
- 11. MANAGEMENT: divide into relevant sub-sections (initial, conservative, medical, surgical, obstetric, intrapartum, emergency, postpartum, long-term, follow-up/surveillance). For treatments include indication, eligibility, contraindications, drug/dose/route/frequency/duration/monitoring/adverse effects/escalation/stopping where given in source. For procedures include indication, preparation, principles, anatomy, complications, postoperative care. Distinguish first-line, second-line, alternatives, rescue. Maternal and fetal safety must be explicit where relevant.
- 12. MANAGEMENT FLOWCHART: verified logic, starting presentation, decision nodes with thresholds, YES/NO branches, treatment selection, escalation/referral, emergency endpoints, observation vs intervention. Keep consistent with Section 11.
- 13. COMPLICATIONS AND PROGNOSIS: maternal, fetal, neonatal, surgical, treatment-related complications; short/long-term outcomes; recurrence; prognostic factors; prevention/management of key complications.
- 14. FOLLOW-UP AND COUNSELLING: follow-up schedule, monitoring parameters, repeat investigations, warning signs, recurrence prevention, lifestyle, contraception, future pregnancy counselling, long-term surveillance — only what is relevant, plus source guidance.
- 15. HIGH-YIELD REVISION: numerical values, drug doses, diagnostic cutoffs, classification summaries, key differences, common exam traps, frequently confused concepts, landmark trials/guidelines and their actual clinical implications (only if in source/established), quick comparison tables, rapid-recall flashcards/MCQs from source as concise Q&A.

## Source fidelity and quality checks before saving

- Reopen/verify the file has all 15 exact section headings in order.
- Ensure no prohibited section titles appear.
- Ensure all important numbers/doses/classifications from the source dump are present somewhere in the output.
- Ensure flowcharts use readable ASCII and are consistent with management text.
- Ensure the file title starts with `MODULE NN — <Exact title>` and the filename matches the task assignment exactly.
- Write the finished document once with the `write` tool (or write then append via edit if large). UTF-8, Windows line endings are acceptable; keep plain text.
- Return a brief completion message listing: module number, filename, approximate word count, and any source-content limitations you noted.
