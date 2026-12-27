# Module Overview Audit - All 40 PG Modules

**Date:** 2026-12-27  
**Scope:** Final QA of the Module Overview card plus the full module page (11 sections, tables, flowcharts) on Modules 01-40. `FINAL_MODULES/*.txt` were not modified; generated module JSON is rebuilt through `scripts/build-app-module-content.mjs`.

## Result

**40/40 module overviews verified - 0 failures across 280 browser page checks (40 modules x 7 viewports: 360, 375, 390, 430, 768, 1024, 1440 px).**

## Final checklist

- [x] Correct module number and full clinical title for all 40 modules (unchanged module records).
- [x] Description contains 35-60 words for all 40 modules (range 35-40).
- [x] Maximum 3 sentences for all 40 modules (max observed 2).
- [x] Simple, professional medical English; each description individually curated in `client/src/data/studio/moduleOverviews.ts`.
- [x] 3-5 key learning-area chips per module (199 chips total).
- [x] Compact guideline/source metadata and study time / yield / progress present for all 40 modules.
- [x] No drug doses, numerical thresholds, trial details, diagnostic algorithms, or flashcard/MCQ counts in overview descriptions.
- [x] No lengthy source bibliography in the overview card.
- [x] All 40 modules render 11 sections, 324 clinical tables (0 empty cells, 0 ragged rows) and 40 curated top-down flowcharts (367 nodes total across modules 01-40 at desktop).
- [x] Overview renders correctly at mobile (360/375/390/430), tablet (768), laptop/desktop (1024/1440) widths.
- [x] Zero console errors, network errors, horizontal overflow, clipped elements, table/flowchart overflow, navigation or tab failures across all 280 checks.

## Per-module completion status

| # | Module title | Words | Sentences | Chips | Guideline / source | 360px | 375px | 390px | 430px | 768px | 1024px | 1440px | Status |
|---|---|---:|---:|---:|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|---|
| 01 | TORCH Infections | 40 | 2 | 4 | Chapter 20: TORCH Infections (Pavika Lal et al.) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 02 | Fetal Growth Restriction (SOGC Guideline No. 442) | 35 | 2 | 5 | SOGC Clinical Practice Guideline No. 442 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 03 | Placenta Praevia & Placenta Accreta Spectrum (PAS) | 35 | 2 | 5 | RCOG Green-top Guideline No. 27a | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 04 | Endometrial / Uterine Cancer (ECA) | 36 | 2 | 5 | ESGO–ESTRO–ESP Guidelines Update 2025 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 05 | Molecular Endometrial Cancer Adjuvant Therapy & Endometrial Hyperplasia | 36 | 2 | 5 | ESGO–ESTRO–ESP 2025 • FIGO 2023 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 06 | Cervical Precancer (CIN), Epigenetics & HPV-Associated Lesions | 37 | 2 | 5 | WHO 2026 HPV Genotyping Guideline | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 07 | Transformation Zone Anatomy & Diagnostic Colposcopy | 39 | 2 | 5 | IFCPC 2011 • ASCCP 2019/2023 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 08 | HPV Virology (E6/E7) & Prophylactic Vaccination | 35 | 2 | 5 | WHO 2022 position paper • SAGE 2026 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 09 | Primary HPV Screening, LSIL/HSIL & Glandular AIS | 37 | 2 | 5 | WHO 2021 screening • WHO 2026 genotyping | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 10 | CIN Treatment Modalities: Ablation, LEEP & Conization | 36 | 2 | 5 | WHO 2021/2026 CIN treatment guidance | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 11 | Symptom Relief, Cancer Pain Ladder & Palliative Care | 36 | 2 | 5 | ESGO 2025 • ASCO/ESMO cancer pain guidance | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 12 | ESGO Follow-Up (PIFU), HPV miRNAs & Oncological Imaging / SLN | 35 | 2 | 5 | ESGO 2025 follow-up • IETA/IOTA | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 13 | Ovarian Cysts in Postmenopausal Women: RCOG GTG 34 | 35 | 2 | 5 | RCOG Green-top Guideline No. 34 (2025) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 14 | Ovarian Hyperstimulation Syndrome (OHSS): RCOG GTG 5 | 35 | 2 | 5 | RCOG Green-top Guideline No. 5 (2026) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 15 | Umbilical Cord Prolapse (UCP): RCOG GTG 50 | 38 | 2 | 5 | RCOG Green-top Guideline No. 50 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 16 | Antenatal Corticosteroids (ACS): RCOG GTG 74 | 35 | 2 | 5 | RCOG Green-top Guideline No. 74 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 17 | Prevention of Early-Onset Neonatal GBS Disease: RCOG GTG 36 | 35 | 2 | 5 | RCOG Green-top Guideline No. 36 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 18 | Assisted Vaginal Birth & OASIS: RCOG GTG 26 & 29 | 36 | 2 | 5 | RCOG Green-top Guidelines No. 26 and 29 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 19 | HIV in Pregnancy & Postpartum: BHIVA 2025 | 38 | 2 | 5 | BHIVA 2025 HIV in pregnancy guideline | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 20 | Hepatitis B in Pregnancy | 35 | 2 | 5 | SMFM Consult Series #69 (2024) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 21 | Uterine Pathology & Mesenchymal Sarcomas | 35 | 2 | 5 | WHO-style lineage classification • FIGO grading | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 22 | Gynae-Oncology Complications, PK/PD & Modern RT | 36 | 2 | 5 | ERAS principles • Calvert dosing • modern RT platforms | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 23 | Chronic Pelvic Pain: RCOG GTG 41 | 37 | 2 | 5 | RCOG Green-top Guideline No. 41 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 24 | Premenstrual Syndrome: ISPMD & NAPS Framework | 36 | 2 | 5 | ISPMD Core PMD framework • DSM-5 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 25 | Shoulder Dystocia: RCOG GTG 42 | 37 | 2 | 5 | RCOG Green-top Guideline No. 42 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 26 | ECV & Breech Presentation: RCOG GTG 20a/20b | 36 | 2 | 5 | RCOG Green-top Guidelines 20a and 20b | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 27 | Obesity in Pregnancy: RCOG GTG 72 | 35 | 2 | 5 | RCOG Green-top Guideline No. 72 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 28 | Pregnancy & Breast Cancer: RCOG GTG 12 | 38 | 2 | 5 | RCOG Green-top Guideline No. 12 (2025) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 29 | Bladder Pain Syndrome: RCOG GTG 70 | 35 | 2 | 5 | RCOG Green-top Guideline No. 70 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 30 | Cardiovascular Disease and Pregnancy (2025 ESC Guidelines) | 36 | 2 | 5 | 2025 ESC Guidelines on cardiovascular disease and pregnancy | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 31 | Heart Failure During Pregnancy and Postpartum (SMFM) | 37 | 2 | 5 | SMFM Consult Series #73 (2025) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 32 | Pregnancy and Heart Disease (ACOG PB 212 / PQCNC) | 35 | 2 | 5 | ACOG Practice Bulletin No. 212 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 33 | Anemia in Pregnancy and Prevention of PPH (FIGO 2025) | 35 | 2 | 5 | FIGO 2025 good practice recommendations | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 34 | Preconception Care: A Strategy to Prevent Preterm Birth (FIGO 2025) | 35 | 2 | 5 | FIGO 2025 good practice recommendations | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 35 | Clinical Practice Guideline: Preconception Care (Arch Gynecol Obstet 2026) | 36 | 2 | 5 | SSGO Clinical Practice Guideline 2026 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 36 | Normal Labor: Physiology, Evaluation and Management | 38 | 2 | 5 | StatPearls: Normal Labor (NBK544290, 2025) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 37 | Antenatal Fetal Health Surveillance (SOGC Guideline No. 441) | 35 | 2 | 5 | SOGC Clinical Practice Guideline No. 441 | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 38 | Antenatal Fetal Surveillance (StatPearls) | 39 | 2 | 5 | StatPearls: Antenatal Fetal Surveillance (NBK537123) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 39 | Normal and Abnormal Puberty (Endotext) | 36 | 2 | 5 | Endotext: Normal and Abnormal Puberty | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |
| 40 | Physiology of Puberty (StatPearls) | 35 | 2 | 5 | StatPearls: Physiology of Puberty (NBK534827) | Pass | Pass | Pass | Pass | Pass | Pass | Pass | Complete |

## Browser verification summary

| Viewport | Modules | Failures | Overview height (min-max px) | Tables | Flowchart nodes | Console errors | Network errors |
|---|---:|---:|---|---:|---:|---:|---:|
| 360px (360x800) | 40 | 0 | 492-616 | 324 | 367 | 0 | 0 |
| 375px (375x812) | 40 | 0 | 488-590 | 324 | 367 | 0 | 0 |
| 390px (390x844) | 40 | 0 | 441-542 | 324 | 367 | 0 | 0 |
| 430px (430x932) | 40 | 0 | 402-516 | 324 | 367 | 0 | 0 |
| 768px (768x1024) | 40 | 0 | 339-396 | 324 | 367 | 0 | 0 |
| 1024px (1024x768) | 40 | 0 | 325-358 | 324 | 367 | 0 | 0 |
| 1440px (1440x900) | 40 | 0 | 325-358 | 324 | 367 | 0 | 0 |

**Automated checks on every module/viewport:** overview present; title matches module record; description 35-60 words and at most 3 sentences; 3-5 learning-area chips; guideline/source present; 4 metadata rows; Save overview control present; 11 sections present and non-empty; heading overflow check; table count matches JSON with 2+ columns, 2+ rows, uniform row widths and no empty cells; table region within viewport; flowchart present with 4+ nodes, legend and no node/figure overflow; 11 section nav buttons; 2 tabs; minimum touch heights; minimum prose font size >= 11 px; overview height ceiling (470 desktop, 500 tablet, 620 mobile); no overview child out of bounds; no page horizontal overflow; no visible element overflowing `main` outside a scroll container; no raw editorial tags, broken decimals or ASCII artifacts; no console errors or network errors. On 390 px and 1440 px each module also got: all 11 nav buttons clicked with anchor landing check; Flashcards <-> Visual Concept Notes tab switch and return check.

### Automated evidence

- `npm run typecheck` - client, server and API typecheck pass.
- `npm test` - 140/140 tests pass across 15 files, including 42 overview tests (`moduleOverviews.test.ts`) and 2 flowchart tests (`moduleFlowcharts.test.ts`).
- `npm run build` - production client and server build pass.
- `node .work/audit-content.cjs` - structural audit: 40 modules, 6651 blocks, 324 tables, 0 empty/ragged/single-column tables, 0 empty cells, 0 diagrams/preformatted separators, 0 meta/placeholder text (1 canonical "Not established in the reviewed sources." for Module 19 Incidence), 0 broken decimals.
- Paragraph readability scan: 2158 paragraphs; 0 paragraphs longer than 6 sentences or 700 characters after parser-level sentence-boundary splitting (clinical wording unchanged).
- Browser audit script: `.work/browser-qa-full.mjs`; machine-readable report: `.work/browser-qa-report.json`; screenshots: `docs/screenshots/final-qa/`.

## Implementation summary

- Added typed, hand-edited overview data for all 40 modules in `client/src/data/studio/moduleOverviews.ts` (short description, 3-5 learning areas, compact guideline/source).
- Rebuilt the overview card in `TrackModuleDirectoryPage.tsx`: PG badge + module number + MODULE OVERVIEW label, prominent full title, comfortable-width paragraph, underlined section dividers, compact learning-area chips, and a subtle metadata row (Guideline / source, Study time, Yield, Progress).
- Kept existing actions: Edit module (when edit mode is unlocked) and Save overview to Vault (now saves the displayed overview text).
- Removed the old 7-12-chip topic filter row from the overview; detailed topic tags remain on module records/editor and drive search.
- Added curated Section 11 flowcharts (`moduleFlowcharts.ts` + `ModuleFlowchart.tsx`) and removed all legacy ASCII/box diagrams from generated module JSON.
- Parser/build pipeline (`scripts/build-app-module-content.mjs`) fixes table row wrapping, splits over-long paragraphs at sentence boundaries, converts a long semicolon list into bullets, strips editorial bracket tags and meta narration (including "note-level" / "in notes" leftovers), normalises headings (Section 09 titled "Laboratory Investigations and Imaging"), and renders tables as real accessible HTML tables with horizontal scroll wrappers.
- Mobile fixes from the final browser QA pass: long slash-separated words now wrap (`break-words` on notes paragraphs, list items, headings and alerts); flowchart legend raised from 10 px to 11 px (12 px on sm+); overview card vertical spacing tightened on mobile so all overviews stay within the 620 px mobile ceiling.

## Known notes / remaining manual review

- Overview copy is curated in `moduleOverviews.ts`; the existing module-details editor continues to edit the legacy `summary` field, not this curated overview data.
- Detailed line-by-line clinical verification of every dose/threshold and clinician sign-off remain pending for all 40 modules (see `docs/SOURCE_VERIFICATION_LOG.md` and `FINAL_MODULE_QA_AUDIT.md`); this audit covers automated/editorial/formatting/responsive QA only.
- The landing-page VisualAtlasDialog and flashcards/MCQs are outside the module overview scope.

## Full overview copy (all 40 modules)

### Module 01 - TORCH Infections

Understand how common congenital infections pass from mother to fetus and cause fetal or neonatal harm. This module covers serology and IgG avidity, targeted investigation and imaging, and the management of toxoplasmosis, syphilis, rubella, CMV, HSV, parvovirus B19 and VZV.

**Key learning areas:** Congenital infection overview / Serology and IgG avidity / Fetal imaging and diagnosis / Organism-specific management  
**Guideline / source:** Chapter 20: TORCH Infections (Pavika Lal et al.)  
**Metadata:** Study time 45 min / Very High Yield

### Module 02 - Fetal Growth Restriction (SOGC Guideline No. 442)

Learn how to distinguish a constitutionally small fetus from pathological fetal growth restriction and why this distinction shapes care. This module covers early and late FGR, placental biomarkers, Doppler surveillance and the timing of delivery.

**Key learning areas:** Constitutional SGA vs FGR / Early and late FGR / Placental biomarkers / Doppler surveillance / Delivery timing  
**Guideline / source:** SOGC Clinical Practice Guideline No. 442  
**Metadata:** Study time 45 min / Very High Yield

### Module 03 - Placenta Praevia & Placenta Accreta Spectrum (PAS)

Understand the diagnosis and care of placenta praevia, low-lying placenta and placenta accreta spectrum. This module covers modern terminology, ultrasound assessment, risk escalation after previous caesarean births, antenatal surveillance and planned delivery or surgical management.

**Key learning areas:** Praevia vs low-lying placenta / Placenta accreta spectrum / Ultrasound diagnosis / Antenatal surveillance / Delivery and surgical care  
**Guideline / source:** RCOG Green-top Guideline No. 27a  
**Metadata:** Study time 45 min / Very High Yield

### Module 04 - Endometrial / Uterine Cancer (ECA)

Learn how endometrial cancer is diagnosed, staged and treated using modern molecular and risk-based approaches. This module covers clinical presentation, tissue diagnosis, molecular classification, surgical staging and risk-adapted adjuvant therapy, including fertility-sparing options for selected women.

**Key learning areas:** Clinical presentation and diagnosis / Molecular classification / FIGO staging / Surgical management / Adjuvant therapy  
**Guideline / source:** ESGO–ESTRO–ESP Guidelines Update 2025  
**Metadata:** Study time 60 min / Very High Yield

### Module 05 - Molecular Endometrial Cancer Adjuvant Therapy & Endometrial Hyperplasia

Understand how molecular classification and clinicopathological risk guide adjuvant treatment after endometrial cancer surgery. This module also covers the diagnosis and management of endometrial hyperplasia, including fertility-sparing options and the effects of tamoxifen and hormone therapy.

**Key learning areas:** Molecular risk groups / Adjuvant therapy selection / Endometrial hyperplasia / LNG-IUS and progestogens / Fertility-sparing care  
**Guideline / source:** ESGO–ESTRO–ESP 2025 • FIGO 2023  
**Metadata:** Study time 55 min / Very High Yield

### Module 06 - Cervical Precancer (CIN), Epigenetics & HPV-Associated Lesions

Understand how HPV infection drives cervical precancer and how histological classification guides follow-up and treatment. This module covers CIN terminology, p16 immunohistochemistry, HPV genotyping, epigenetic mechanisms, risk assessment, natural history and when ablation or excision is appropriate.

**Key learning areas:** CIN grading and LAST terminology / HPV E6/E7 and epigenetics / p16 immunohistochemistry / HPV genotyping / Follow-up and treatment  
**Guideline / source:** WHO 2026 HPV Genotyping Guideline  
**Metadata:** Study time 45 min / Very High Yield

### Module 07 - Transformation Zone Anatomy & Diagnostic Colposcopy

Learn the anatomy of the cervical transformation zone and how to perform and document a diagnostic colposcopy. This module covers colposcopic technique, acetic acid and iodine findings, biopsy rules, scoring systems, transformation-zone classification and referral thresholds for suspected invasion.

**Key learning areas:** Transformation-zone anatomy / IFCPC colposcopy terminology / Acetic acid and Lugol iodine / Biopsy and scoring / Suspected invasion  
**Guideline / source:** IFCPC 2011 • ASCCP 2019/2023  
**Metadata:** Study time 45 min / Very High Yield

### Module 08 - HPV Virology (E6/E7) & Prophylactic Vaccination

Learn how human papillomavirus causes cervical cancer and how vaccination prevents persistent infection and disease. This module covers viral structure, E6 and E7 oncoproteins, natural history, vaccine types, dose schedules and the WHO elimination targets.

**Key learning areas:** HPV structure and genome / E6 and E7 oncoproteins / Natural history / Vaccine products and schedules / Cervical cancer elimination  
**Guideline / source:** WHO 2022 position paper • SAGE 2026  
**Metadata:** Study time 45 min / Very High Yield

### Module 09 - Primary HPV Screening, LSIL/HSIL & Glandular AIS

Learn the principles of HPV-based cervical screening and the clinical management of abnormal screening results. Understand risk-based assessment, cervical precancer classification, glandular abnormalities and the appropriate follow-up, treatment or referral pathways used in modern cervical screening programmes.

**Key learning areas:** HPV screening / Genotype-based risk assessment / LSIL and HSIL / Glandular abnormalities and AIS / Management and follow-up  
**Guideline / source:** WHO 2021 screening • WHO 2026 genotyping  
**Metadata:** Study time 50 min / Very High Yield

### Module 10 - CIN Treatment Modalities: Ablation, LEEP & Conization

Understand how to choose between ablative and excisional treatment for cervical intraepithelial neoplasia. This module covers ablation eligibility, cryotherapy, thermal and laser techniques, LEEP and cold-knife conization, complications, obstetric risk and the principles of post-treatment surveillance.

**Key learning areas:** Ablation vs excision / Ablation eligibility and techniques / LEEP and conization / Complications and obstetric risk / Post-treatment surveillance  
**Guideline / source:** WHO 2021/2026 CIN treatment guidance  
**Metadata:** Study time 45 min / Very High Yield

### Module 11 - Symptom Relief, Cancer Pain Ladder & Palliative Care

Learn how to relieve pain and other symptoms in women with advanced gynaecological cancer. This module covers palliative care assessment, the analgesic ladder, morphine use and titration, opioid adverse effects, neuropathic pain and non-pain symptom management.

**Key learning areas:** Early palliative care / Pain and symptom assessment / Analgesic ladder and morphine / Opioid adverse effects / Neuropathic and non-pain care  
**Guideline / source:** ESGO 2025 • ASCO/ESMO cancer pain guidance  
**Metadata:** Study time 50 min / Very High Yield

### Module 12 - ESGO Follow-Up (PIFU), HPV miRNAs & Oncological Imaging / SLN

Understand modern follow-up and imaging in gynaecological cancer care. This module covers patient-initiated follow-up and safety netting, HPV microRNA biology, ultrasound and MRI assessment, adnexal mass classification, sentinel lymph-node mapping, ultrastaging and their clinical applications.

**Key learning areas:** Patient-initiated follow-up / HPV miRNA biology / Ultrasound and MRI assessment / IOTA and ADNEX models / Sentinel node mapping  
**Guideline / source:** ESGO 2025 follow-up • IETA/IOTA  
**Metadata:** Study time 48 min / Very High Yield

### Module 13 - Ovarian Cysts in Postmenopausal Women: RCOG GTG 34

Learn how to assess and manage ovarian cysts found after menopause. This module covers simple and complex cyst morphology, ultrasound and CA-125 interpretation, risk scoring, conservative follow-up, surgical referral and genetic risk assessment and counselling.

**Key learning areas:** Simple vs complex cysts / Ultrasound and CA-125 / Risk of malignancy index / Follow-up and referral / BRCA and Lynch assessment  
**Guideline / source:** RCOG Green-top Guideline No. 34 (2025)  
**Metadata:** Study time 45 min / Very High Yield

### Module 14 - Ovarian Hyperstimulation Syndrome (OHSS): RCOG GTG 5

Understand the causes, recognition and management of ovarian hyperstimulation syndrome in assisted reproduction. This module covers risk factors, severity grading, fluid and thrombosis management, admission criteria, paracentesis and prevention strategies including agonist trigger and freeze-all.

**Key learning areas:** VEGF and capillary leak / Early vs late OHSS / Severity and red flags / Outpatient and inpatient care / Prevention strategies  
**Guideline / source:** RCOG Green-top Guideline No. 5 (2026)  
**Metadata:** Study time 45 min / Very High Yield

### Module 15 - Umbilical Cord Prolapse (UCP): RCOG GTG 50

Learn how to recognise and manage umbilical cord prolapse as an obstetric emergency. This module covers risk factors, diagnosis from fetal heart rate changes, immediate positioning and cord elevation, rapid delivery and supportive measures to protect the fetus.

**Key learning areas:** Presentation and risk factors / Diagnosis and fetal monitoring / Immediate resuscitation / Expedited birth / Transfer and documentation  
**Guideline / source:** RCOG Green-top Guideline No. 50  
**Metadata:** Study time 40 min / Very High Yield

### Module 16 - Antenatal Corticosteroids (ACS): RCOG GTG 74

Understand how antenatal corticosteroids improve fetal lung maturation and reduce complications associated with preterm birth. This module covers treatment eligibility, appropriate drug regimens, timing, maternal safety and the important neonatal outcomes that guide clinical decisions.

**Key learning areas:** Indications and eligibility / Gestational-age recommendations / Betamethasone and dexamethasone / Maternal and neonatal effects / Monitoring and repeat courses  
**Guideline / source:** RCOG Green-top Guideline No. 74  
**Metadata:** Study time 40 min / Very High Yield

### Module 17 - Prevention of Early-Onset Neonatal GBS Disease: RCOG GTG 36

Learn how to prevent early-onset group B streptococcal disease in newborns. This module covers maternal colonisation, risk-based screening and prophylaxis, swab collection, intrapartum antibiotic regimens, neonatal observation and the differences between RCOG and ACOG approaches.

**Key learning areas:** GBS colonisation and risk / Screening and swab collection / Intrapartum antibiotic prophylaxis / Neonatal assessment / RCOG vs ACOG strategy  
**Guideline / source:** RCOG Green-top Guideline No. 36  
**Metadata:** Study time 40 min / Very High Yield

### Module 18 - Assisted Vaginal Birth & OASIS: RCOG GTG 26 & 29

Understand how to perform assisted vaginal birth safely and recognise obstetric anal sphincter injury. This module covers station classification, prerequisites, vacuum and forceps use, stopping rules, episiotomy, perineal tear grading, repair, follow-up and future pregnancy counselling.

**Key learning areas:** Classification and prerequisites / Vacuum vs forceps / Stopping rules and episiotomy / Sultan tear grading / Repair and follow-up  
**Guideline / source:** RCOG Green-top Guidelines No. 26 and 29  
**Metadata:** Study time 55 min / Very High Yield

### Module 19 - HIV in Pregnancy & Postpartum: BHIVA 2025

Learn how to reduce mother-to-child HIV transmission and care for women living with HIV through pregnancy and postpartum. This module covers antiretroviral therapy, viral-load monitoring, delivery planning, neonatal prophylaxis, infant testing and feeding decisions for mother and infant.

**Key learning areas:** Prevention of transmission / Antiretroviral therapy / Viral-load monitoring / Delivery planning / Neonatal care and feeding  
**Guideline / source:** BHIVA 2025 HIV in pregnancy guideline  
**Metadata:** Study time 45 min / Very High Yield

### Module 20 - Hepatitis B in Pregnancy

Understand how to screen for hepatitis B in pregnancy and prevent transmission to the newborn. This module covers serological interpretation, maternal treatment thresholds, third-trimester tenofovir, intrapartum care, neonatal immunoprophylaxis, post-vaccination infant testing and breastfeeding guidance.

**Key learning areas:** Antenatal screening and serology / Maternal antiviral therapy / Intrapartum management / Neonatal prophylaxis / Infant testing and breastfeeding  
**Guideline / source:** SMFM Consult Series #69 (2024)  
**Metadata:** Study time 40 min / Very High Yield

### Module 21 - Uterine Pathology & Mesenchymal Sarcomas

Learn a practical lineage-based approach to uterine tumours and their mimics. This module covers endometrial hyperplasia and carcinoma, smooth-muscle tumour variants, leiomyosarcoma, endometrial stromal sarcoma, adenosarcoma and carcinosarcoma, with key diagnostic criteria and examiner pitfalls.

**Key learning areas:** Lineage-based classification / Endometrial hyperplasia and carcinoma / Leiomyoma variants and LMS / Endometrial stromal sarcoma / Adenosarcoma and carcinosarcoma  
**Guideline / source:** WHO-style lineage classification • FIGO grading  
**Metadata:** Study time 45 min / Very High Yield

### Module 22 - Gynae-Oncology Complications, PK/PD & Modern RT

Understand common surgical complications, drug principles and radiotherapy options in gynaecological oncology. This module covers vascular and urinary injury, lymphocele, chylous ascites, pelvic infection, ERAS care, prognostic scores, Calvert dosing and modern radiotherapy techniques in practice.

**Key learning areas:** Surgical and urinary complications / Lymphocele and chylous ascites / ERAS and prognostic scores / Pharmacokinetics and Calvert dosing / Modern radiotherapy  
**Guideline / source:** ERAS principles • Calvert dosing • modern RT platforms  
**Metadata:** Study time 40 min / Very High Yield

### Module 23 - Chronic Pelvic Pain: RCOG GTG 41

Learn a structured, mechanism-based approach to chronic pelvic pain. This module covers pain mechanisms, gynaecological and non-gynaecological causes, history and examination, the limited role of laparoscopy, hormonal trials, neuropathic analgesia, physiotherapy and multidisciplinary care and shared goals.

**Key learning areas:** Pain mechanisms / Gynaecological causes / Non-gynaecological causes / Assessment and red flags / Multimodal management  
**Guideline / source:** RCOG Green-top Guideline No. 41  
**Metadata:** Study time 40 min / Very High Yield

### Module 24 - Premenstrual Syndrome: ISPMD & NAPS Framework

Understand how to diagnose and manage premenstrual syndrome and premenstrual dysphoric disorder. This module covers luteal-phase symptom patterns, prospective symptom diaries, differential diagnosis, non-drug measures, SSRIs, hormonal treatments and specialist care options when symptoms remain severe.

**Key learning areas:** PMS and PMDD criteria / Prospective symptom diary / Differential diagnosis / Non-drug and SSRI treatment / Hormonal and specialist care  
**Guideline / source:** ISPMD Core PMD framework • DSM-5  
**Metadata:** Study time 35 min / Very High Yield

### Module 25 - Shoulder Dystocia: RCOG GTG 42

Learn how to recognise and manage shoulder dystocia during vaginal birth. This module covers risk factors, the limits of prediction, call for help, manoeuvres in sequence, avoidance of fundal pressure, documentation and neonatal follow-up for the family.

**Key learning areas:** Recognition and risk factors / Initial response and positioning / Manoeuvres and escalation / Documentation / Neonatal and maternal follow-up  
**Guideline / source:** RCOG Green-top Guideline No. 42  
**Metadata:** Study time 40 min / Very High Yield

### Module 26 - ECV & Breech Presentation: RCOG GTG 20a/20b

Understand how to counsel and manage breech presentation at term and external cephalic version. This module covers ECV timing, predictors of success, tocolysis, monitoring, anti-D administration and the choice between planned caesarean and vaginal breech birth.

**Key learning areas:** Breech presentation and types / ECV eligibility and timing / Technique and monitoring / Vaginal breech birth / Caesarean and counselling  
**Guideline / source:** RCOG Green-top Guidelines 20a and 20b  
**Metadata:** Study time 40 min / Very High Yield

### Module 27 - Obesity in Pregnancy: RCOG GTG 72

Learn how to provide respectful, risk-based care for women with obesity before and during pregnancy. This module covers preconception advice, antenatal risk assessment, thromboprophylaxis, fetal surveillance, intrapartum care, safe caesarean technique and comprehensive postpartum support.

**Key learning areas:** Preconception and early care / Antenatal risk assessment / VTE thromboprophylaxis / Fetal surveillance and birth / Postpartum and bariatric care  
**Guideline / source:** RCOG Green-top Guideline No. 72  
**Metadata:** Study time 45 min / Very High Yield

### Module 28 - Pregnancy & Breast Cancer: RCOG GTG 12

Learn how to diagnose and treat breast cancer during pregnancy and postpartum while protecting the fetus and supporting informed choices. This module covers imaging, biopsy, surgery, chemotherapy, sentinel node technique, delivery timing, breastfeeding restrictions and future pregnancy planning.

**Key learning areas:** Diagnosis and imaging / Surgery and sentinel node / Chemotherapy in pregnancy / Delivery timing / Future pregnancy planning  
**Guideline / source:** RCOG Green-top Guideline No. 12 (2025)  
**Metadata:** Study time 40 min / Very High Yield

### Module 29 - Bladder Pain Syndrome: RCOG GTG 70

Understand how to recognise and manage bladder pain syndrome in women. This module covers diagnosis, exclusion of mimics, pain triggers, cystoscopy, pelvic floor therapy, oral and intravesical treatments, and when to refer for specialist care.

**Key learning areas:** Definition and diagnosis / Differential diagnosis / Cystoscopy and Hunner lesions / Oral and intravesical therapy / Pelvic floor and referral  
**Guideline / source:** RCOG Green-top Guideline No. 70  
**Metadata:** Study time 35 min / Very High Yield

### Module 30 - Cardiovascular Disease and Pregnancy (2025 ESC Guidelines)

Understand how to assess and manage cardiovascular disease before, during and after pregnancy. This module covers risk classification, Pregnancy Heart Team care, counselling, diagnostics, delivery planning and specific conditions such as cardiomyopathy, aortopathy and pulmonary hypertension.

**Key learning areas:** mWHO risk classification / Pregnancy Heart Team / Preconception counselling / Diagnosis and imaging / Condition-specific management  
**Guideline / source:** 2025 ESC Guidelines on cardiovascular disease and pregnancy  
**Metadata:** Study time 55 min / Very High Yield

### Module 31 - Heart Failure During Pregnancy and Postpartum (SMFM)

Learn how to recognise and manage heart failure during pregnancy and the postpartum period. This module covers risk factors, diagnosis, safe medication use, peripartum cardiomyopathy, delivery planning, postpartum monitoring and team-based specialist care across the perinatal period.

**Key learning areas:** Diagnosis in pregnancy / Medication safety / Peripartum cardiomyopathy / Delivery planning / Postpartum monitoring and teamwork  
**Guideline / source:** SMFM Consult Series #73 (2025)  
**Metadata:** Study time 25 min / High Yield

### Module 32 - Pregnancy and Heart Disease (ACOG PB 212 / PQCNC)

Understand how to counsel and care for women with heart disease through pregnancy and postpartum. This module covers cardiac risk assessment, diagnostic testing in pregnancy, lesion-specific counselling, anticoagulation, delivery planning, perimortem caesarean and postpartum follow-up.

**Key learning areas:** Cardiac risk assessment / Diagnosis in pregnancy / Lesion-specific counselling / Delivery and anticoagulation / Postpartum follow-up  
**Guideline / source:** ACOG Practice Bulletin No. 212  
**Metadata:** Study time 45 min / Very High Yield

### Module 33 - Anemia in Pregnancy and Prevention of PPH (FIGO 2025)

Learn how to prevent and treat anemia in pregnancy to reduce maternal risk and postpartum haemorrhage. This module covers screening, severity grading, iron and folate supplementation, parenteral iron, transfusion, haemoglobinopathy care and infection prevention strategies.

**Key learning areas:** Definition and severity / Screening and diagnosis / Iron and folate supplementation / Transfusion and parenteral iron / PPH prevention  
**Guideline / source:** FIGO 2025 good practice recommendations  
**Metadata:** Study time 45 min / Very High Yield

### Module 34 - Preconception Care: A Strategy to Prevent Preterm Birth (FIGO 2025)

Understand how preconception care can reduce preterm birth and improve outcomes for mother and baby. This module covers reproductive timing, obstetric history, assisted reproduction, medical and lifestyle factors, infections and evidence-based preconception interventions and counselling.

**Key learning areas:** Preterm birth burden / Risk factors across domains / Interpregnancy interval / Lifestyle and medical care / Preconception interventions  
**Guideline / source:** FIGO 2025 good practice recommendations  
**Metadata:** Study time 40 min / High Yield

### Module 35 - Clinical Practice Guideline: Preconception Care (Arch Gynecol Obstet 2026)

Understand preconception care as an ongoing process rather than a single visit. This module covers age-related risks, nutrition, folic acid, weight and bariatric surgery, substance use, vaccination, infections, chronic disease and obstetric history in pregnancy planning.

**Key learning areas:** Preconception care principles / Nutrition and folic acid / Lifestyle and substance use / Infections and vaccination / Medical and obstetric risk  
**Guideline / source:** SSGO Clinical Practice Guideline 2026  
**Metadata:** Study time 50 min / Very High Yield

### Module 36 - Normal Labor: Physiology, Evaluation and Management

Learn the physiology of normal labor and how to evaluate and support progress safely. This module covers the three Ps, cardinal movements, true versus false labor, stage and phase thresholds, fetal monitoring, third-stage care and delayed cord clamping.

**Key learning areas:** Physiology and the three Ps / True vs false labor / Cardinal movements / Stages and progress / Intrapartum and third-stage care  
**Guideline / source:** StatPearls: Normal Labor (NBK544290, 2025)  
**Metadata:** Study time 40 min / Very High Yield

### Module 37 - Antenatal Fetal Health Surveillance (SOGC Guideline No. 441)

Understand how to select and apply structured antenatal fetal health surveillance. This module covers appropriate risk-based testing, fetal movement monitoring, symphysis-fundal height, non-stress tests, biophysical profiles and Doppler, communication, shared decision-making and clear clinical documentation.

**Key learning areas:** Risk-based surveillance / Fetal movement monitoring / NST and biophysical profile / Doppler and fluid assessment / Communication and escalation  
**Guideline / source:** SOGC Clinical Practice Guideline No. 441  
**Metadata:** Study time 30 min / Very High Yield

### Module 38 - Antenatal Fetal Surveillance (StatPearls)

Learn the methods used to monitor fetal wellbeing and reduce stillbirth risk. This module covers indications for testing, kick counts, non-stress testing, contraction stress testing, biophysical profile, modified biophysical profile and umbilical artery Doppler, with their benefits and limitations.

**Key learning areas:** Indications for testing / Kick counts and NST / Contraction stress test / Biophysical profile / Doppler and limitations  
**Guideline / source:** StatPearls: Antenatal Fetal Surveillance (NBK537123)  
**Metadata:** Study time 40 min / Very High Yield

### Module 39 - Normal and Abnormal Puberty (Endotext)

Understand normal pubertal development and how to evaluate its disorders. This module covers gonadarche, adrenarche, Tanner staging, the GnRH pulse generator, premature and precocious puberty, delayed puberty, diagnostic work-up and treatment principles in girls and boys.

**Key learning areas:** Normal puberty and Tanner staging / Gonadarche and adrenarche / Precocious puberty / Delayed puberty / Diagnosis and treatment  
**Guideline / source:** Endotext: Normal and Abnormal Puberty  
**Metadata:** Study time 50 min / Very High Yield

### Module 40 - Physiology of Puberty (StatPearls)

Learn the hormonal and physical changes that drive puberty in girls and boys. This module covers GnRH pulsatility, gonadotropins, sex steroids, the growth spurt, adrenarche, pubertal sequences, clinical assessment and common disorders of pubertal timing.

**Key learning areas:** GnRH pulse generator / Hormonal changes / Female and male sequences / Growth and adrenarche / Pubertal disorders  
**Guideline / source:** StatPearls: Physiology of Puberty (NBK534827)  
**Metadata:** Study time 35 min / Very High Yield

## Screenshot inventory

- `docs/screenshots/final-qa/module-01-overview-360.png`
- `docs/screenshots/final-qa/module-33-flowchart-360.png`
- `docs/screenshots/final-qa/module-11-tables-390.png`
- `docs/screenshots/final-qa/module-15-flowchart-390.png`
- `docs/screenshots/final-qa/module-01-overview-1440.png`
- `docs/screenshots/final-qa/module-39-flowchart-1440.png`

_Generated from the curated implementation data and the live browser audit report (2026-12-27T04:52:04.378Z)._
