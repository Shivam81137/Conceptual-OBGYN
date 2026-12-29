# Module Diagrams Audit — Visual Concept Notes (PG, Modules 01–40)

Date: 2026-12-29 · Scope: schematic diagrams/flowcharts added inside body sections 01–10 of every PG module's Visual Concept Notes. Section 11 management flowcharts (existing, one per module) are unchanged and complemented, not duplicated.

## Totals
- **120 diagrams** across 40 modules (3 per module), plus the 40 existing Section 11 management flowcharts.
- Kinds: algorithm 18, cascade 9, causal-chain 23, classification 16, comparison 19, cycle 5, threshold-scale 18, timeline 12.
- Section placement: §02 20, §05 3, §06 38, §07 3, §08 28, §09 3, §10 25.
- Data: `client/src/data/module-diagrams/diagram-NN.json` (per-module lazy chunks, ~160 KB total source) loaded by `client/src/data/studio/moduleDiagrams.ts`; renderer `client/src/components/studio/ModuleDiagram.tsx`; integration in `VisualConceptNotes.tsx` (diagram renders inside its assigned section, after the opening block). Initial bundle impact: none for diagram data (lazy chunks, same pattern as final-modules); renderer code only.

## Accuracy method ("verified correct")
- Every diagram was derived **only** from that module's own finalized text (`client/src/data/final-modules/module-NN.json`), its overview, or its Section 11 flowchart. No external sources, no invented doses/thresholds/percentages/staging criteria.
- Automated provenance check (also a unit test): every numeric token appearing in any diagram title/caption/node must appear verbatim in that module's source JSON. Result at audit time: **all numeric tokens found in source**.
- Each diagram carries an internal source attribution: "Module NN · Section SS (section title)". No fabricated external citations.
- Management/algorithm diagrams include escalation/red-flag steps where the module states them.
- Known judgement call: Module 04 molecular-group percentages use the module's note-level estimates (~7/28/39/26%) from its classification table rather than the 2025 FIGO distribution also present in that module.

## Limitations
- Schematic labelled diagrams only — not anatomical illustrations or imaging. They visualise relationships/thresholds already in the text; they do not add new clinical content.
- Content is bounded by the module sources: if a module text is wrong or superseded, its diagrams inherit that. Guideline currency was not re-verified against external sources in this pass.
- No screenshot/visual verification was possible in the build environment; verification is typecheck + tests + production build + HTTP checks. A browser pass (desktop + mobile, light + dark) is recommended.

## Per-module diagrams

### Module 01 — TORCH Infections (3 diagrams)
- §02 · classification · **Paired IgM/IgG serology: the 2 x 2 matrix** — The four paired-serology patterns and what each means; maternal serology proves maternal infection only, not fetal infection. (Source: Module 01 · Section 02 (Definition))
- §06 · timeline · **Gestational timing: transmission rises, damage falls** — Why the same TORCH organism causes different disease at different gestational ages: early infection damages most, late infection transmits more. (Source: Module 01 · Section 06 (Pathophysiology))
- §07 · comparison · **Fetal and neonatal signatures by organism** — Pattern clues that point to a specific TORCH organism; no single ultrasound finding is pathognomonic. (Source: Module 01 · Section 07 (Clinical Features))

### Module 02 — Fetal Growth Restriction (SOGC Guideline No. 442) (3 diagrams)
- §02 · comparison · **Constitutional SGA versus early- and late-onset FGR** — Being small is not the same as being growth-restricted: the Delphi/SOGC criteria separate constitutional smallness from pathological FGR by gestation. (Source: Module 02 · Section 02 (Definition))
- §06 · cascade · **Chronological sequence of hypoxic deterioration** — The ordered Doppler and biophysical cascade of worsening placental insufficiency in early FGR, ending in stillbirth if undelivered. (Source: Module 02 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **FGR stage ladder: surveillance and delivery window** — Severity bands from constitutional SGA to preterminal decompensation, with the delivery window each stage carries. (Source: Module 02 · Section 08 (Diagnosis))

### Module 03 — Placenta Praevia & Placenta Accreta Spectrum (PAS) (3 diagrams)
- §02 · threshold-scale · **Placental edge distance from the internal os** — Modern terminology beyond 16 weeks is defined purely by edge-to-os distance; Grade I-IV and minor/major are obsolete. (Source: Module 03 · Section 02 (Definition))
- §06 · causal-chain · **PAS pathogenesis: from caesarean scar to invasion** — How a hysterotomy scar removes the decidual barrier and lets trophoblast invade progressively deeper. (Source: Module 03 · Section 06 (Pathophysiology))
- §08 · classification · **FIGO grades of placenta accreta spectrum** — Depth of villous invasion defines the FIGO grade; scar dehiscence without villous invasion is not PAS. (Source: Module 03 · Section 08 (Diagnosis))

### Module 04 — Endometrial / Uterine Cancer (ECA) (3 diagrams)
- §05 · classification · **Endometrial cancer risk factors by mechanism** — Risk is grouped by mechanism: unopposed oestrogen and metabolic factors dominate, with Lynch syndrome the key hereditary route. (Source: Module 04 · Section 05 (Risk Factors))
- §06 · causal-chain · **Endometrioid pathway: oestrogen to carcinoma** — The oestrogen-driven route from proliferation through atypical hyperplasia to endometrioid carcinoma, with its characteristic mutations. (Source: Module 04 · Section 06 (Pathophysiology))
- §08 · classification · **Four molecular groups of endometrial carcinoma** — TCGA/ProMisE groups defined by POLE, MMR and p53 status; POLEmut takes precedence, then MMRd, when several apply. (Source: Module 04 · Section 08 (Diagnosis))

### Module 05 — Molecular Endometrial Cancer Adjuvant Therapy & Endometrial Hyperplasia (3 diagrams)
- §06 · causal-chain · **Oestrogen-driven hyperplasia to carcinoma** — The two hyperplasia categories sit at very different points on the road to endometrioid carcinoma. (Source: Module 05 · Section 06 (Pathophysiology))
- §08 · comparison · **Hyperplasia without atypia, atypical EH, carcinoma** — WHO 2014 splits hyperplasia by cytological atypia alone; that single feature changes cancer risk, treatment and surveillance intensity. (Source: Module 05 · Section 08 (Diagnosis))
- §10 · threshold-scale · **Adjuvant therapy escalation by ESGO risk group** — Postoperative adjuvant treatment escalates with recurrence risk, from observation alone to combined chemoradiation; uncertain categories go to MDT. (Source: Module 05 · Section 10 (Management))

### Module 06 — Cervical Precancer (CIN), Epigenetics & HPV-Associated Lesions (3 diagrams)
- §02 · classification · **CIN grades mapped to LAST two-tier terminology** — Richart CIN 1-3 grades by epithelial thickness map onto LSIL/HSIL; the basement membrane stays intact in all precancer. (Source: Module 06 · Section 02 (Definition))
- §06 · causal-chain · **Stepwise HPV cervical carcinogenesis** — From basal-cell entry through productive infection to persistent transforming infection and, after years, stromal invasion. (Source: Module 06 · Section 06 (Pathophysiology))
- §08 · algorithm · **When tissue p16 IHC should adjudicate** — p16 block positivity supports HSIL only with compatible H&E morphology; it never upgrades unequivocal CIN 1 on its own. (Source: Module 06 · Section 08 (Diagnosis))

### Module 07 — Transformation Zone Anatomy & Diagnostic Colposcopy (3 diagrams)
- §02 · classification · **IFCPC transformation-zone types 1 to 3** — TZ type is defined by whether the upper limit of the TZ and SCJ can be seen, not simply by endocervical location. (Source: Module 07 · Section 02 (Definition))
- §06 · causal-chain · **Formation of the transformation zone** — Oestrogen eversion plus acid-driven reserve-cell metaplasia creates the TZ, the target of colposcopy and HPV neoplasia. (Source: Module 07 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **Immediate CIN3+ risk bands and action** — ASCCP 2019 action is set by estimated immediate CIN3+ risk from current plus prior results, not by a cytology label alone. (Source: Module 07 · Section 08 (Diagnosis))

### Module 08 — HPV Virology (E6/E7) & Prophylactic Vaccination (3 diagrams)
- §02 · comparison · **HPV vaccine products compared by type coverage** — All are L1 virus-like-particle, prophylactic-only vaccines; they differ in which HPV types they cover, not in treating existing infection. (Source: Module 08 · Section 02 (Definition))
- §06 · cycle · **HPV infection cycle in basal epithelium** — The differentiation-dependent life cycle: most infections clear, a minority persist with deregulated E6/E7. (Source: Module 08 · Section 06 (Pathophysiology))
- §08 · classification · **HPV gene functions: early, late and oncoproteins** — E6 and E7 are the transforming oncoproteins; E2 restrains them and L1 is the vaccine antigen. (Source: Module 08 · Section 08 (Diagnosis))

### Module 09 — Primary HPV Screening, LSIL/HSIL & Glandular AIS (3 diagrams)
- §06 · causal-chain · **Transforming HPV infection to CIN3** — Persistent high-risk HPV, not transient productive infection, drives transforming HSIL through E6/E7 effects on p53 and Rb. (Source: Module 09 · Section 06 (Pathophysiology))
- §09 · threshold-scale · **WHO 2026 HPV genotype risk groups** — Extended genotyping ranks carcinogenic HPV types from lower relative risk (1d) to the highest-priority group (1a) to guide treat-versus-triage decisions. (Source: Module 09 · Section 09 (Laboratory Investigations and Imaging))
- §10 · algorithm · **AGC and AIS glandular pathway** — AGC follows a separate, more aggressive glandular pathway: colposcopy regardless of HPV result, with diagnostic excision for AIS to exclude invasion. (Source: Module 09 · Section 10 (Management))

### Module 10 — CIN Treatment Modalities: Ablation, LEEP & Conization (3 diagrams)
- §06 · classification · **Transformation zone types and visibility** — TZ type determines whether the whole lesion can be seen and covered, and therefore whether ablation is eligible or excision is required. (Source: Module 10 · Section 06 (Pathophysiology))
- §02 · comparison · **Ablative versus excisional modalities** — The defining distinction is the specimen: ablation destroys tissue in situ, while excision removes the transformation zone for grading, margins and occult invasion. (Source: Module 10 · Section 02 (Definition))
- §09 · timeline · **Post-treatment HPV surveillance timeline** — HPV-based test of cure and surveillance follow treatment regardless of modality, on WHO or ASCCP schedules. (Source: Module 10 · Section 09 (Laboratory Investigations and Imaging))

### Module 11 — Symptom Relief, Cancer Pain Ladder & Palliative Care (3 diagrams)
- §06 · comparison · **Nociceptive, neuropathic and mixed pain** — Pain mechanism determines treatment: neuropathic pain responds poorly to opioids alone and usually needs an adjuvant, and mixed pain is classified by its neuropathic component. (Source: Module 11 · Section 06 (Pathophysiology))
- §08 · comparison · **ESAS-r, POS/IPOS and ECS-CP compared** — The three tools measure different things and must not be confused: symptom intensity, multidimensional outcome, and pain complexity. (Source: Module 11 · Section 08 (Diagnosis))
- §10 · algorithm · **Opioid-induced constipation escalation** — Prevent opioid-induced constipation from the start, exclude obstruction before escalating, and reserve PAMORAs for constipation persisting despite laxatives. (Source: Module 11 · Section 10 (Management))

### Module 12 — ESGO Follow-Up (PIFU), HPV miRNAs & Oncological Imaging / SLN (3 diagrams)
- §06 · comparison · **miR-21, miR-34a and miR-29 roles** — The three exam miRNAs have opposing roles — one oncomiR and two tumour-suppressive — and all remain investigational biomarkers, not routine screening tests. (Source: Module 12 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **Nodal deposit size after ultrastaging** — Ultrastaging classifies sentinel-node deposits by size from isolated tumour cells to macrometastasis; ITCs are not automatically equivalent to macrometastatic disease. (Source: Module 12 · Section 08 (Diagnosis))
- §10 · algorithm · **Sentinel node mapping and failed mapping** — SLN mapping is algorithmic: remove mapped and suspicious nodes, assess each side separately, and follow the side-specific rule when mapping fails. (Source: Module 12 · Section 10 (Management))

### Module 13 — Ovarian Cysts in Postmenopausal Women: RCOG GTG 34 (3 diagrams)
- §02 · comparison · **Simple versus complex cyst morphology** — Simple versus complex refers to morphology, not size: any departure from the strict simple definition moves the cyst into the complex or suspicious category. (Source: Module 13 · Section 02 (Definition))
- §08 · cascade · **RMI I calculation and threshold** — RMI I multiplies the ultrasound score, menopausal score and CA-125; at or above the RCOG threshold it triggers CT and gynaecological oncology referral, without diagnosing cancer. (Source: Module 13 · Section 08 (Diagnosis))
- §10 · timeline · **Conservative pathway for simple cysts** — Asymptomatic simple cysts follow a size-based pathway with defined review points, and any growth, morphology change or symptoms move the woman to specialist evaluation. (Source: Module 13 · Section 10 (Management))

### Module 14 — Ovarian Hyperstimulation Syndrome (OHSS): RCOG GTG 5 (3 diagrams)
- §06 · causal-chain · **VEGF capillary leak and compartment paradox** — OHSS is a systemic capillary-leak syndrome: fluid leaves the intravascular space for third spaces, so total-body overload and intravascular depletion coexist. (Source: Module 14 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **OHSS severity grades mild to critical** — RCOG/HFEA grading combines symptoms, ascites, haematocrit and organ criteria; categories overlap and grading must be repeated as severity can escalate abruptly. (Source: Module 14 · Section 08 (Diagnosis))
- §10 · cascade · **OHSS prevention in high-risk cycles** — Prevention is layered for predicted high responders, combining protocol, trigger and transfer strategy rather than any single measure. (Source: Module 14 · Section 10 (Management))

### Module 15 — Umbilical Cord Prolapse (UCP): RCOG GTG 50 (3 diagrams)
- §02 · classification · **Presentation, occult and overt prolapse** — Membrane status and cord position distinguish the three entities; occult prolapse may show only a fetal heart rate abnormality. (Source: Module 15 · Section 02 (Definition))
- §06 · causal-chain · **Cord compression to fetal acidosis** — Compression between presenting part and pelvis obstructs umbilical flow — venous first, then arterial — producing the CTG change and, if prolonged, hypoxic injury. (Source: Module 15 · Section 06 (Pathophysiology))
- §10 · cascade · **Decompression adjuncts while preparing birth** — Decompression measures are simultaneous adjuncts to the fastest safe birth, never a substitute for it, and the cord is never replaced. (Source: Module 15 · Section 10 (Management))

### Module 16 — Antenatal Corticosteroids (ACS): RCOG GTG 74 (3 diagrams)
- §06 · causal-chain · **ACS, surfactant and lung maturation** — Antenatal corticosteroids cross the placenta and accelerate surfactant production and structural lung maturation, reducing RDS and other prematurity morbidity. (Source: Module 16 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **Gestational windows for ACS decisions** — The recommendation changes with gestation: offer in the standard window, individualise late preterm, and discuss rather than routinely give before early-term planned caesarean. (Source: Module 16 · Section 08 (Diagnosis))
- §10 · timeline · **Benefit window after the first dose** — Benefit develops over hours to days and is time-limited, so a partial course may still help and indicated birth is never delayed to complete it. (Source: Module 16 · Section 10 (Management))

### Module 17 — Prevention of Early-Onset Neonatal GBS Disease: RCOG GTG 36 (3 diagrams)
- §06 · causal-chain · **From maternal carriage to early-onset GBS disease** — Shows how asymptomatic GBS carriage becomes neonatal invasive disease through intrapartum exposure, and where prophylaxis interrupts transmission without eradicating carriage. (Source: Module 17 · Section 06 (Pathophysiology))
- §08 · comparison · **RCOG risk-based versus ACOG culture-based strategy** — Contrasts the two national GBS prevention strategies, which must not be mixed into a hybrid protocol. (Source: Module 17 · Section 08 (Diagnosis))
- §02 · classification · **Maternal GBS states and what each one demands** — Separates carriage, bacteriuria, significant urinary infection and suspected intra-amniotic infection, because each carries a different action. (Source: Module 17 · Section 02 (Definition))

### Module 18 — Assisted Vaginal Birth & OASIS: RCOG GTG 26 & 29 (3 diagrams)
- §06 · causal-chain · **How sphincter injury produces OASIS symptoms** — Links second-stage stretch and instrumental force to external and internal sphincter disruption and the distinct symptoms each produces. (Source: Module 18 · Section 06 (Pathophysiology))
- §08 · classification · **Sultan classification of perineal tears** — Grades perineal trauma by the structures involved, with the 50 percent external sphincter thickness line separating 3a from 3b. (Source: Module 18 · Section 08 (Diagnosis))
- §10 · algorithm · **Vacuum and forceps stopping rules** — Sets the abandonment thresholds for each instrument so a failing attempt stops early and the route of birth is reassessed. (Source: Module 18 · Section 10 (Management))

### Module 19 — HIV in Pregnancy & Postpartum: BHIVA 2025 (3 diagrams)
- §06 · causal-chain · **Three windows of vertical HIV transmission** — Shows in-utero, intrapartum and postnatal transmission routes and the prevention lever that applies to each window. (Source: Module 19 · Section 06 (Pathophysiology))
- §08 · timeline · **Infant HIV PCR testing timeline by risk** — Maps the PCR schedule for low-risk and high-risk infants, with prophylaxis never delayed for a laboratory result. (Source: Module 19 · Section 08 (Diagnosis))
- §10 · algorithm · **Low-risk versus high-risk neonatal prophylaxis** — Applies the four low-risk criteria to choose between zidovudine monotherapy and combination neonatal prophylaxis. (Source: Module 19 · Section 10 (Management))

### Module 20 — Hepatitis B in Pregnancy (3 diagrams)
- §06 · causal-chain · **Why high maternal HBV DNA defeats immunoprophylaxis** — Explains how rising maternal viral load reduces neonatal immunoprophylaxis success and why perinatal infection so often becomes chronic. (Source: Module 20 · Section 06 (Pathophysiology))
- §08 · classification · **Interpreting the hepatitis B triple panel** — Classifies the five HBsAg, anti-HBs and total anti-HBc patterns and the action each pattern requires. (Source: Module 20 · Section 08 (Diagnosis))
- §02 · threshold-scale · **HBV DNA thresholds: treating mother versus protecting baby** — Orders the separate HBV DNA thresholds for maternal-health treatment and perinatal prophylaxis, which must not be confused. (Source: Module 20 · Section 02 (Definition))

### Module 21 — Uterine Pathology & Mesenchymal Sarcomas (3 diagrams)
- §06 · causal-chain · **Hyperplasia to carcinoma: the endometrioid pathway** — Traces glandular proliferation under unopposed oestrogen through atypia to endometrioid carcinoma. (Source: Module 21 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **FIGO architectural grade by solid growth** — Bands endometrioid carcinoma grade by the proportion of solid non-squamous growth, excluding squamous areas. (Source: Module 21 · Section 08 (Diagnosis))
- §02 · comparison · **Biphasic uterine tumours: benign or malignant glands?** — Compares biphasic lesions by whether the epithelial and stromal components are benign or malignant, which decides the name. (Source: Module 21 · Section 02 (Definition))

### Module 22 — Gynae-Oncology Complications, PK/PD & Modern RT (3 diagrams)
- §06 · causal-chain · **Carboplatin dosing by target AUC and renal clearance** — Shows why carboplatin dose follows renal clearance and target exposure rather than body surface area alone. (Source: Module 22 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **Glasgow Prognostic Score bands** — Bands the inflammation-based GPS and modified GPS by CRP and albumin, highlighting where the two scores disagree. (Source: Module 22 · Section 08 (Diagnosis))
- §02 · classification · **Modern radiotherapy techniques at a glance** — Classifies contemporary radiotherapy approaches by the problem each technique is designed to solve. (Source: Module 22 · Section 02 (Definition))

### Module 23 — Chronic Pelvic Pain: RCOG GTG 41 (3 diagrams)
- §06 · causal-chain · **Central sensitisation: pain outliving its trigger** — Explains how altered central processing maintains and amplifies pelvic pain after the original tissue trigger resolves. (Source: Module 23 · Section 06 (Pathophysiology))
- §08 · comparison · **Four pain mechanisms and their clinical clues** — Compares visceral, somatic, neuropathic and nociplastic pain by description and the clue that identifies each mechanism. (Source: Module 23 · Section 08 (Diagnosis))
- §10 · algorithm · **Hormonal trial for cyclical pelvic pain** — Sequences a time-limited hormonal trial before laparoscopy, with red-flag escalation and honest interpretation of the response. (Source: Module 23 · Section 10 (Management))

### Module 24 — Premenstrual Syndrome: ISPMD & NAPS Framework (3 diagrams)
- §06 · cycle · **The premenstrual symptom cycle** — Maps symptoms across the menstrual cycle, from the symptom-free follicular interval through luteal symptoms to resolution with menses. (Source: Module 24 · Section 06 (Pathophysiology))
- §08 · comparison · **PMS versus PMDD versus premenstrual exacerbation** — Distinguishes the broad PMS syndrome, severe affective PMDD and exacerbation of an underlying disorder by timing and criteria. (Source: Module 24 · Section 08 (Diagnosis))
- §10 · algorithm · **Stepwise escalation for premenstrual disorders** — Steps from foundation measures through drug options to specialist ovarian suppression, with mood-safety screening throughout. (Source: Module 24 · Section 10 (Management))

### Module 25 — Shoulder Dystocia: RCOG GTG 42 (3 diagrams)
- §06 · causal-chain · **From shoulder impaction to fetal hypoxia** — Shows how impaction after head delivery prolongs the head-to-body interval and threatens fetal oxygenation. (Source: Module 25 · Section 06 (Pathophysiology))
- §05 · threshold-scale · **Estimated fetal weight thresholds in context** — Places the current individualised-discussion trigger alongside historical figures that are not automatic caesarean rules. (Source: Module 25 · Section 05 (Risk Factors))
- §10 · algorithm · **After delivery: mother, baby and the record** — Post-event pathway complementing the manoeuvre sequence: assess both patients, document contemporaneously and debrief. (Source: Module 25 · Section 10 (Management))

### Module 26 — ECV & Breech Presentation: RCOG GTG 20a/20b (3 diagrams)
- §02 · classification · **Breech types by hip and knee attitude** — Classifies breech by fetal attitude and presenting part, highlighting the cord-prolapse risk of footling breech. (Source: Module 26 · Section 02 (Definition))
- §05 · comparison · **What favours or blocks successful ECV** — Contrasts predictors of ECV success with factors that reduce it and conditions where ECV should not be attempted. (Source: Module 26 · Section 05 (Risk Factors))
- §10 · timeline · **ECV timing by parity** — Shows when ECV is offered by parity and why earlier routine attempts are avoided in uncomplicated singletons. (Source: Module 26 · Section 10 (Management))

### Module 27 — Obesity in Pregnancy: RCOG GTG 72 (3 diagrams)
- §02 · threshold-scale · **BMI categories and continuous risk** — Orders adult BMI categories from overweight to class III obesity, with risk rising continuously across the range. (Source: Module 27 · Section 02 (Definition))
- §06 · causal-chain · **How excess adiposity multiplies pregnancy risk** — Traces metabolic, vascular and mechanical pathways from adiposity to maternal and fetal complications. (Source: Module 27 · Section 06 (Pathophysiology))
- §10 · timeline · **Obesity care from preconception to postpartum** — Timeline of supplementation, risk-based prophylaxis, birth planning and postpartum reassessment. (Source: Module 27 · Section 10 (Management))

### Module 28 — Pregnancy & Breast Cancer: RCOG GTG 12 (3 diagrams)
- §06 · cascade · **How pregnancy changes mask breast cancer** — Shows the diagnostic-delay mechanism: physiological breast changes obscure a lump until disease progresses. (Source: Module 28 · Section 06 (Pathophysiology))
- §09 · comparison · **Imaging and biopsy choices in pregnancy** — Compares first-line ultrasound, selective mammography, gadolinium MRI and core biopsy for a breast lump in pregnancy. (Source: Module 28 · Section 09 (Laboratory Investigations and Imaging))
- §10 · timeline · **Cancer treatment timing by gestation** — Maps surgery, chemotherapy and deferred therapies against trimester and delivery timing. (Source: Module 28 · Section 10 (Management))

### Module 29 — Bladder Pain Syndrome: RCOG GTG 70 (3 diagrams)
- §06 · cycle · **The bladder pain, sleep and mood cycle** — Shows how peripheral bladder sensitivity, central amplification and sleep/mood disturbance maintain chronic pain. (Source: Module 29 · Section 06 (Pathophysiology))
- §02 · comparison · **BPS versus its closest mimics** — Distinguishes bladder pain syndrome from overactive bladder and acute bacterial cystitis by the defining role of pain. (Source: Module 29 · Section 02 (Definition))
- §10 · cascade · **Stepwise multimodal BPS management ladder** — Escalates from self-care and pelvic floor down-training to oral, intravesical and refractory specialist options. (Source: Module 29 · Section 10 (Management))

### Module 30 — Cardiovascular Disease and Pregnancy (2025 ESC Guidelines) (3 diagrams)
- §06 · timeline · **Haemodynamic load across pregnancy and delivery** — Tracks rising volume and output through labour and the abrupt preload shifts after delivery. (Source: Module 30 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **mWHO 2.0 classes from I to IV** — Orders the five mWHO 2.0 risk classes with their risk descriptors and example conditions. (Source: Module 30 · Section 08 (Diagnosis))
- §10 · algorithm · **Delivery planning in cardiovascular disease** — Delivery decisions complementing risk classification: mode, timing and postpartum surveillance. (Source: Module 30 · Section 10 (Management))

### Module 31 — Heart Failure During Pregnancy and Postpartum (SMFM) (3 diagrams)
- §06 · causal-chain · **Why a vulnerable ventricle decompensates** — Links pregnancy volume load and postpartum autotransfusion to decompensation in reduced systolic function. (Source: Module 31 · Section 06 (Pathophysiology))
- §08 · classification · **Heart failure by ventricle involved** — Classifies heart failure by the ventricle affected and the congestion pattern each produces. (Source: Module 31 · Section 08 (Diagnosis))
- §10 · comparison · **Heart failure drugs: stop, continue, substitute** — Contrasts drug classes to stop in pregnancy with beta-blockers to continue and hydralazine as an alternative. (Source: Module 31 · Section 10 (Management))

### Module 32 — Pregnancy and Heart Disease (ACOG PB 212 / PQCNC) (3 diagrams)
- §06 · timeline · **Cardiac output rise across pregnancy and labour** — Quantifies the cardiac output rise by trimester, its labour peak and postpartum normalisation. (Source: Module 32 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **mWHO classes and cardiac event rates** — Orders mWHO classes by quoted cardiac event rate, with class IV labelled pregnancy contraindicated in this framework. (Source: Module 32 · Section 08 (Diagnosis))
- §10 · algorithm · **Maternal cardiac arrest response** — Escalation pathway for maternal cardiac arrest, including uterine displacement and resuscitative hysterotomy. (Source: Module 32 · Section 10 (Management))

### Module 33 — Anemia in Pregnancy and Prevention of PPH (FIGO 2025) (3 diagrams)
- §02 · threshold-scale · **FIGO haemoglobin severity bands** — FIGO uses one anaemia threshold in all trimesters and postpartum, with severity graded by haemoglobin. Bands are ordered from lowest to highest haemoglobin. (Source: Module 33 · Section 02 (Definition))
- §06 · cycle · **Anaemia to postpartum haemorrhage vicious cycle** — Antepartum anaemia reduces tolerance of blood loss and promotes atony, so bleeding then worsens anaemia. Correcting anaemia before delivery is therefore a PPH-prevention strategy. (Source: Module 33 · Section 06 (Pathophysiology))
- §10 · algorithm · **Escalation beyond oral iron therapy** — Oral iron failure, intolerance or severe disease triggers parenteral iron or transfusion rather than continued oral therapy alone. Transfusion is rescue therapy, not a substitute for iron. (Source: Module 33 · Section 10 (Management))

### Module 34 — Preconception Care: A Strategy to Prevent Preterm Birth (FIGO 2025) (3 diagrams)
- §02 · threshold-scale · **Preterm birth categories by gestation** — Gestational-age categories used for preterm birth risk estimates, ordered from earliest to latest birth. Spontaneous and iatrogenic preterm birth are separate causal categories. (Source: Module 34 · Section 02 (Definition))
- §06 · causal-chain · **Infection and inflammation pathway to preterm birth** — Ascending or systemic infection activates inflammatory mediators that ripen the cervix, remodel membranes and contract the myometrium. This is one of several preterm birth pathways. (Source: Module 34 · Section 06 (Pathophysiology))
- §10 · cascade · **Next-pregnancy surveillance after cervical risk** — A history of preterm birth, PPROM or cervical surgery is converted before conception into a documented surveillance plan for the next pregnancy. Specialist referral is part of the pathway, not an afterthought. (Source: Module 34 · Section 10 (Management))

### Module 35 — Clinical Practice Guideline: Preconception Care (Arch Gynecol Obstet 2026) (3 diagrams)
- §02 · comparison · **Risk-based folic acid doses compared** — Folic acid dose depends on risk group and timing, and the SSGO thresholds should not be mixed with other guidelines. High-risk dosing is time-limited around conception and early pregnancy. (Source: Module 35 · Section 02 (Definition))
- §06 · causal-chain · **Obesity metabolic pathway to pregnancy complications** — Obesity disturbs the metabolic and endometrial environment before conception, raising risks that track into pregnancy. Weight optimisation therefore needs lead time before conception. (Source: Module 35 · Section 06 (Pathophysiology))
- §10 · algorithm · **Recurrent pregnancy loss work-up pathway** — Recurrent loss is investigated for anatomical, chromosomal, thyroid and antiphospholipid causes, without routine thrombophilia testing. APS treatment requires persistent laboratory confirmation. (Source: Module 35 · Section 10 (Management))

### Module 36 — Normal Labor: Physiology, Evaluation and Management (3 diagrams)
- §02 · timeline · **Stages and phases of normal labor** — Labor progresses from latent and active first stage through birth of the neonate and placenta, with an optional fourth stage for monitoring. Dilatation and duration thresholds separate normal from prolonged labor. (Source: Module 36 · Section 02 (Definition))
- §06 · cascade · **Seven cardinal movements of labor** — The fetal head negotiates a pelvis whose inlet is widest transversely by flexing, rotating internally, then extending under the pubic bone. Restitution realigns the head with the shoulders before expulsion. (Source: Module 36 · Section 06 (Pathophysiology))
- §08 · algorithm · **Diagnosing active-phase arrest of labor** — Arrest must not be diagnosed before 6 cm or without ruptured membranes and a defined period without cervical change. Persistent arrest requires escalation rather than indefinite observation. (Source: Module 36 · Section 08 (Diagnosis))

### Module 37 — Antenatal Fetal Health Surveillance (SOGC Guideline No. 441) (3 diagrams)
- §06 · causal-chain · **Progressive fetal compromise before decompensation** — Uteroplacental insufficiency first redistributes fetal blood flow, then alters movement, heart-rate control and biophysical components. A single normal test does not exclude acute events such as abruption or cord accidents. (Source: Module 37 · Section 06 (Pathophysiology))
- §08 · classification · **Basic, non-routine and safety components of surveillance** — SOGC 441 separates routine risk-based care from non-routine testing reserved for a clear indication. Communication and escalation protocols are a formal component, not an optional extra. (Source: Module 37 · Section 08 (Diagnosis))
- §10 · algorithm · **Reduced fetal movements escalation pathway** — Reduced movements require immediate presentation regardless of counting technique, followed by trained assessment in the whole clinical picture. Abnormal or concerning findings escalate to transfer or delivery decisions. (Source: Module 37 · Section 10 (Management))

### Module 38 — Antenatal Fetal Surveillance (StatPearls) (3 diagrams)
- §06 · cascade · **Order of biophysical behaviour loss in compromise** — Fetal behaviours are lost in a characteristic sequence as compromise progresses, so the biophysical profile score falls in a predictable direction. Amniotic fluid reflects longer-term placental function. (Source: Module 38 · Section 06 (Pathophysiology))
- §08 · threshold-scale · **Biophysical profile scores and actions** — BPP scores are ordered from most abnormal to normal, with delivery thresholds that also depend on gestational age. Each of the five components scores 2 or 0, for a maximum of 10. (Source: Module 38 · Section 08 (Diagnosis))
- §10 · algorithm · **Nonreactive NST confirmation and escalation** — A nonreactive NST is not equivalent to fetal acidosis, especially before 32 weeks or with sleep and sedating drugs. Confirmation and correction of maternal factors precede delivery decisions, while acute abruption or cord prolapse bypass surveillance. (Source: Module 38 · Section 10 (Management))

### Module 39 — Normal and Abnormal Puberty (Endotext) (3 diagrams)
- §06 · causal-chain · **KNDy pulse generator and the MKRN3 brake** — Puberty begins when central braking falls and KNDy neurons drive pulsatile GnRH release. Loss of the MKRN3 brake permits premature activation of the same pathway. (Source: Module 39 · Section 06 (Pathophysiology))
- §07 · comparison · **Benign variants versus central precocious puberty** — Isolated breast or pubic-hair development without growth acceleration differs from progressive, normally sequenced central precocious puberty. Bone age and gonadotropins separate the patterns. (Source: Module 39 · Section 07 (Clinical Features))
- §08 · algorithm · **Evaluating precocious puberty by gonadotropins** — Basal and stimulated LH separate central activation from peripheral sex-steroid excess and benign variants. Very early onset, male sex or neurological red flags prompt imaging and specialist escalation. (Source: Module 39 · Section 08 (Diagnosis))

### Module 40 — Physiology of Puberty (StatPearls) (3 diagrams)
- §06 · cycle · **HPG axis activation and negative feedback** — Waning central inhibition allows kisspeptin neurons to generate GnRH pulses, driving gonadotropins and sex steroids. Negative feedback then keeps hormone levels stable. (Source: Module 40 · Section 06 (Pathophysiology))
- §07 · timeline · **Female pubertal sequence and timing** — In girls thelarche is first and menarche is a late event, with ovulation following months later. Pubic hair alone reflects adrenarche and does not by itself prove central puberty. (Source: Module 40 · Section 07 (Clinical Features))
- §08 · algorithm · **Evaluating delayed puberty by LH and FSH** — Delayed puberty is separated into low-gonadotropin central causes and high-gonadotropin gonadal failure, with constitutional delay eventually progressing spontaneously. Anosmia, visual defects or rapid virilisation are red flags for specialist assessment. (Source: Module 40 · Section 08 (Diagnosis))
