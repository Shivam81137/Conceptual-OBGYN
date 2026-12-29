# Practice Bank Audit — PG Flashcards & Rapid MCQs

Expansion of the Flashcards & Rapid MCQs tab for all 40 PG modules: **+15 flashcards and +15 MCQs per module** (600 new flashcards, 600 new MCQs), taking every module from 15 cards / 10 MCQs to **30 cards / 25 MCQs** and the PG track from 600/400 to **1,200 flashcards / 1,000 MCQs** in total.

## Architecture

- New items live in lazy per-module JSON chunks (`client/src/data/practice-bank/practice-NN.json`, ~13 kB each), loaded by `client/src/data/studio/practiceBank.ts` only when a module's Flashcards & Rapid MCQs tab opens — same pattern as the module diagrams. They are merged with the bundled items in `TrackModuleDirectoryPage`; ratings, MCQ answers, mastered/needs-review chips and progress all work across the merged set (progress denominators use static extra counts, numerators use the new items' id prefixes, so directory progress is accurate without loading every chunk).
- If a bank chunk fails to load, the tab says so and the bundled 15/10 items keep working. Bank items are never merged while content editing is active, so they cannot leak into saved overrides. UG is unaffected.
- Directory rows and track totals show merged counts (30 cards · 25 MCQs per PG module).
- Bundle impact: production index chunk 1,617.74 kB → ~1,623 kB (loader + integration only); the 40 practice chunks are precached by the PWA service worker (precache entries 110 → ~150), so the full bank works offline after first load. Directory/⌘K search still indexes the bundled items only; new bank items are not in the search haystack (loading all banks for search was judged not worth the cost).

## Accuracy / verification method

- Every new item was authored **only** from that module's own finalized text (`client/src/data/final-modules/module-NN.json`), overview, existing notes/cards/MCQs, diagrams, or Section 11 flowchart — five authoring groups of eight modules, each required to read the existing 15 card fronts / 10 MCQ stems first and choose different angles. No external sources were used and no citations invented; each item carries a `sourceSection` naming the finalized section it was drawn from.
- Automated test suite (`client/src/data/studio/practiceBank.test.ts`, part of `npm test`):
  - all 40 modules have a bank with >=15/+15 and merged counts >=30/>=25 (totals >=1,200/>=1,000); static counts match the JSON exactly;
  - schema: unique ids (`pgNN-xfNN` / `pgNN-xqNN`, no collision with bundled ids), exactly 4 distinct options, `answerIndex` 0–3, non-empty bounded text, valid `sourceSection`;
  - answer-position balance per module (each position >=2 and <=50%) and >=6 case-based MCQs per module, <=2 negative stems;
  - no duplicate or near-duplicate (token-Jaccard >=0.9) fronts/stems vs the bundled items or within the bank;
  - **numeric provenance: every numeric token in every new item appears in that module's finalized source JSON** — zero invented doses/thresholds/percentages. Vignette details are digit-free unless the number exists in the source.
- Aggregate quality stats: 421/600 new MCQs are case-based vignettes (70%); only 3 negative (EXCEPT/NOT) stems in the whole bank; overall answer distribution A/B/C/D = 153/155/142/150. Source-section spread of the 1,200 new items: §01 30, §02 87, §03 18, §04 9, §05 95, §06 126, §07 80, §08 222, §09 93, §10 440 (Section 10 dominates because the finalized modules concentrate management/complications/follow-up content there; Sections 03/04 incidence/prevalence are qualitative in many modules and were not padded with invented figures).

## Per-module counts

| Module | Title | Flashcards before → after | MCQs before → after | Case-based (new) | Answer distribution A/B/C/D (new) |
|---|---|---|---|---|---|
| 01 | TORCH Infections | 15 → 30 | 10 → 25 | 12/15 | 3/4/4/4 |
| 02 | Fetal Growth Restriction (SOGC Guideline No. 442) | 15 → 30 | 10 → 25 | 12/15 | 4/3/4/4 |
| 03 | Placenta Praevia & Placenta Accreta Spectrum (PAS) | 15 → 30 | 10 → 25 | 12/15 | 4/4/3/4 |
| 04 | Endometrial / Uterine Cancer (ECA) | 15 → 30 | 10 → 25 | 9/15 | 4/4/4/3 |
| 05 | Molecular Endometrial Cancer Adjuvant Therapy & Endometrial Hyperplasia | 15 → 30 | 10 → 25 | 14/15 | 3/4/4/4 |
| 06 | Cervical Precancer (CIN), Epigenetics & HPV-Associated Lesions | 15 → 30 | 10 → 25 | 11/15 | 4/3/4/4 |
| 07 | Transformation Zone Anatomy & Diagnostic Colposcopy | 15 → 30 | 10 → 25 | 8/15 | 4/4/3/4 |
| 08 | HPV Virology (E6/E7) & Prophylactic Vaccination | 15 → 30 | 10 → 25 | 7/15 | 4/4/4/3 |
| 09 | Primary HPV Screening, LSIL/HSIL & Glandular AIS | 15 → 30 | 10 → 25 | 9/15 | 4/3/4/4 |
| 10 | CIN Treatment Modalities: Ablation, LEEP & Conization | 15 → 30 | 10 → 25 | 9/15 | 4/4/4/3 |
| 11 | Symptom Relief, Cancer Pain Ladder & Palliative Care | 15 → 30 | 10 → 25 | 12/15 | 4/4/4/3 |
| 12 | ESGO Follow-Up (PIFU), HPV miRNAs & Oncological Imaging / SLN | 15 → 30 | 10 → 25 | 10/15 | 3/4/4/4 |
| 13 | Ovarian Cysts in Postmenopausal Women: RCOG GTG 34 | 15 → 30 | 10 → 25 | 10/15 | 4/4/4/3 |
| 14 | Ovarian Hyperstimulation Syndrome (OHSS): RCOG GTG 5 | 15 → 30 | 10 → 25 | 11/15 | 3/4/5/3 |
| 15 | Umbilical Cord Prolapse (UCP): RCOG GTG 50 | 15 → 30 | 10 → 25 | 10/15 | 4/4/4/3 |
| 16 | Antenatal Corticosteroids (ACS): RCOG GTG 74 | 15 → 30 | 10 → 25 | 10/15 | 3/4/5/3 |
| 17 | Prevention of Early-Onset Neonatal GBS Disease: RCOG GTG 36 | 15 → 30 | 10 → 25 | 11/15 | 3/4/4/4 |
| 18 | Assisted Vaginal Birth & OASIS: RCOG GTG 26 & 29 | 15 → 30 | 10 → 25 | 13/15 | 4/3/4/4 |
| 19 | HIV in Pregnancy & Postpartum: BHIVA 2025 | 15 → 30 | 10 → 25 | 14/15 | 4/4/3/4 |
| 20 | Hepatitis B in Pregnancy | 15 → 30 | 10 → 25 | 13/15 | 4/4/4/3 |
| 21 | Uterine Pathology & Mesenchymal Sarcomas | 15 → 30 | 10 → 25 | 13/15 | 3/4/4/4 |
| 22 | Gynae-Oncology Complications, PK/PD & Modern RT | 15 → 30 | 10 → 25 | 13/15 | 4/3/4/4 |
| 23 | Chronic Pelvic Pain: RCOG GTG 41 | 15 → 30 | 10 → 25 | 14/15 | 4/4/3/4 |
| 24 | Premenstrual Syndrome: ISPMD & NAPS Framework | 15 → 30 | 10 → 25 | 14/15 | 4/4/4/3 |
| 25 | Shoulder Dystocia: RCOG GTG 42 | 15 → 30 | 10 → 25 | 8/15 | 4/4/3/4 |
| 26 | ECV & Breech Presentation: RCOG GTG 20a/20b | 15 → 30 | 10 → 25 | 7/15 | 4/4/3/4 |
| 27 | Obesity in Pregnancy: RCOG GTG 72 | 15 → 30 | 10 → 25 | 9/15 | 4/4/3/4 |
| 28 | Pregnancy & Breast Cancer: RCOG GTG 12 | 15 → 30 | 10 → 25 | 7/15 | 4/4/3/4 |
| 29 | Bladder Pain Syndrome: RCOG GTG 70 | 15 → 30 | 10 → 25 | 8/15 | 4/4/3/4 |
| 30 | Cardiovascular Disease and Pregnancy (2025 ESC Guidelines) | 15 → 30 | 10 → 25 | 8/15 | 4/4/3/4 |
| 31 | Heart Failure During Pregnancy and Postpartum (SMFM) | 15 → 30 | 10 → 25 | 8/15 | 4/4/3/4 |
| 32 | Pregnancy and Heart Disease (ACOG PB 212 / PQCNC) | 15 → 30 | 10 → 25 | 9/15 | 4/4/3/4 |
| 33 | Anemia in Pregnancy and Prevention of PPH (FIGO 2025) | 15 → 30 | 10 → 25 | 10/15 | 4/4/3/4 |
| 34 | Preconception Care: A Strategy to Prevent Preterm Birth (FIGO 2025) | 15 → 30 | 10 → 25 | 11/15 | 4/4/3/4 |
| 35 | Clinical Practice Guideline: Preconception Care (Arch Gynecol Obstet 2026) | 15 → 30 | 10 → 25 | 13/15 | 4/4/3/4 |
| 36 | Normal Labor: Physiology, Evaluation and Management | 15 → 30 | 10 → 25 | 9/15 | 4/4/3/4 |
| 37 | Antenatal Fetal Health Surveillance (SOGC Guideline No. 441) | 15 → 30 | 10 → 25 | 9/15 | 4/4/3/4 |
| 38 | Antenatal Fetal Surveillance (StatPearls) | 15 → 30 | 10 → 25 | 11/15 | 4/4/3/4 |
| 39 | Normal and Abnormal Puberty (Endotext) | 15 → 30 | 10 → 25 | 12/15 | 4/4/3/4 |
| 40 | Physiology of Puberty (StatPearls) | 15 → 30 | 10 → 25 | 11/15 | 4/4/3/4 |

## Verification results

- `npm run typecheck` — passed (client, server, content-api).
- `npm test` — 308/308 passed, 22 files (baseline 303; +5 practice-bank tests).
- `npm run build` — passed; 40 practice chunks emitted and precached; only the pre-existing index-chunk size warning.
- Dev server: landing 200, `/track/pg` 200, API `/health` 200; a practice-bank chunk probe returned 200 with the expected data. No screenshot/visual verification was possible in this environment.

## Limitations

- Content is bounded by each module's finalized source text; guideline currency was not re-verified against external sources in this pass, and answers are "verified" against the module sources, not independently against current guidelines.
- Vignettes are schematic teaching scenarios, not real cases; some distractors are deliberately clearly wrong (exam-trap style) rather than all being equally plausible.
- Counts are exactly +15/+15 per module by design (quality and verification over padding); this is a substantial practice bank, not a claim of the maximum conceivable number of questions.
- New bank items are not included in directory/⌘K search indexing.
