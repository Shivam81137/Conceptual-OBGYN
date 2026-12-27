/**
 * Curated, student-facing management flowcharts for Section 11 of each module.
 *
 * These replace the raw ASCII flowcharts from the source modules. Each chart is
 * a simple top-down decision tree with explicit branches; the renderer in
 * ModuleFlowchart.tsx turns the parent links into clean visual cards.
 *
 * Row format: [id, parentId | null, branchLabel | '', kind, text]
 */

export type FlowKind = 'start' | 'assess' | 'decision' | 'action' | 'emergency' | 'endpoint';

export interface FlowchartNode {
  id: string;
  parent: string | null;
  branch?: string;
  kind: FlowKind;
  text: string;
}

export interface ModuleFlowchart {
  title: string;
  nodes: FlowchartNode[];
}

type Row = [string, string | null, string, FlowKind, string];

const fc = (title: string, rows: Row[]): ModuleFlowchart => ({
  title,
  nodes: rows.map(([id, parent, branch, kind, text]) => ({
    id,
    parent,
    branch: branch || undefined,
    kind,
    text,
  })),
});

export const MODULE_FLOWCHARTS: Record<string, ModuleFlowchart[]> = {
  '01': [
    fc('Maternal TORCH serology and the fetal diagnostic gateway', [
      ['s', null, '', 'start', 'Suspected maternal TORCH infection (exposure, symptoms or fetal ultrasound red flag)'],
      ['a1', 's', '', 'assess', 'Paired maternal IgM and IgG; review gestational age and timing of exposure'],
      ['d1', 'a1', '', 'decision', 'IgM positive?'],
      ['d2', 'd1', 'YES', 'decision', 'IgG positive?'],
      ['a2', 'd2', 'YES', 'assess', 'Check IgG avidity and repeat serology to date infection'],
      ['d3', 'a2', '', 'decision', 'Low avidity (<30%)?'],
      ['a3', 'd3', 'YES', 'assess', 'Recent infection: detailed fetal ultrasound; amniotic-fluid PCR when the organism-specific window opens'],
      ['d4', 'a3', '', 'decision', 'Amniotic-fluid PCR positive?'],
      ['e1', 'd4', 'YES', 'endpoint', 'Confirms fetal infection, not disease severity: counsel and start organism-specific management'],
      ['e2', 'd4', 'NO', 'endpoint', 'Negative PCR does not exclude infection: continue ultrasound surveillance and specialist review'],
      ['e3', 'd3', 'NO', 'endpoint', 'Past infection or immunity: reassure'],
      ['a4', 'd1', 'NO', 'assess', 'IgM-negative: check IgG to classify susceptible versus immune'],
      ['d5', 'a4', '', 'decision', 'IgG positive?'],
      ['e4', 'd5', 'YES', 'endpoint', 'Past infection or immunity; check rubella vaccination status'],
      ['e5', 'd5', 'NO', 'endpoint', 'Susceptible: prevention counselling; vaccinate where available'],
      ['a5', 'd2', 'NO', 'assess', 'Recent infection (<10 days): confirm serology, date infection and arrange detailed fetal ultrasound'],
      ['e6', 'a5', '', 'endpoint', 'Refer to specialist pathway; avoid amniocentesis if mother is HIV- or HBsAg-positive'],
    ]),
  ],
  '02': [
    fc('Diagnostic and aetiological pathway for a suspected small fetus', [
      ['s', null, '', 'start', 'Suspected small fetus (low symphyseal-fundal height or major risk factor)'],
      ['a1', 's', '', 'assess', 'Confirm dating; estimate fetal weight or AC; repeat biometry at least 14 days apart'],
      ['d1', 'a1', '', 'decision', 'Congenital anomaly present?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Genetic and infection work-up (QF-PCR/CMA; targeted CMV and toxoplasma testing); manage anomaly pathway'],
      ['a2', 'd1', 'NO', 'assess', 'Apply Gordijn Delphi/ SOGC 442 criteria for gestational age'],
      ['d2', 'a2', '', 'decision', 'FGR criteria met?'],
      ['e2', 'd2', 'NO', 'endpoint', 'Constitutional SGA (3rd–10th centile, normal growth and Dopplers): individualised surveillance'],
      ['a3', 'd2', 'YES', 'assess', 'Assign FGR stage; start growth scan and umbilical/MCA Doppler surveillance'],
      ['a4', 'a3', '', 'action', 'Aetiology work-up: placental (PlGF, uterine/umbilical Doppler), genetic and infection; pre-eclampsia surveillance'],
      ['e3', 'a4', '', 'endpoint', 'Term FGR with reassuring surveillance: plan delivery at 38+0–39+0 weeks per local pathway'],
    ]),
  ],
  '03': [
    fc('Placental localisation and delivery pathway', [
      ['s', null, '', 'start', '18+6–21+6 week anomaly scan: low-lying placenta or praevia suggested'],
      ['a1', 's', '', 'assess', 'Confirm with transvaginal ultrasound; measure placental edge from the internal os'],
      ['d1', 'a1', '', 'decision', 'Placental edge ≥20 mm?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Normal placental location: routine care'],
      ['a2', 'd1', 'NO', 'assess', 'Low-lying placenta (<20 mm) or praevia: repeat transvaginal scan at 32 weeks (cervical length if <34 weeks)'],
      ['d2', 'a2', '', 'decision', 'Edge ≥20 mm at 32 weeks?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Resolved (>90%): routine care'],
      ['d3', 'd2', 'NO', 'decision', 'Symptomatic or recurrent bleeding?'],
      ['e3', 'd3', 'YES', 'emergency', 'Admit: corticosteroids, individualised delivery 34+0–36+6 weeks; immediate caesarean for life-threatening haemorrhage'],
      ['a3', 'd3', 'NO', 'assess', 'Asymptomatic: final transvaginal scan at 36 weeks'],
      ['d4', 'a3', '', 'decision', 'Edge ≤10 mm or covers internal os?'],
      ['e4', 'd4', 'YES', 'endpoint', 'Planned caesarean section; if PAS suspected, deliver with specialist team and blood products'],
      ['e5', 'd4', 'NO', 'endpoint', 'Edge 11–20 mm: trial of vaginal birth with counselling and active third-stage precautions'],
    ]),
  ],
  '04': [
    fc('Postmenopausal bleeding diagnostic pathway', [
      ['s', null, '', 'start', 'Postmenopausal bleeding or abnormal uterine bleeding'],
      ['a1', 's', '', 'assess', 'History, examination and transvaginal ultrasound endometrial thickness (5 mm triage threshold)'],
      ['d1', 'a1', '', 'decision', 'Thickened endometrium (>5 mm), focal lesion or persistent/recurrent bleeding?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Low-risk thin endometrium: explain, safety-net and reassess if bleeding recurs'],
      ['a2', 'd1', 'YES', 'assess', 'Endometrial tissue biopsy (Pipelle or office biopsy); ultrasound is not histology'],
      ['d2', 'a2', '', 'decision', 'Histology confirms carcinoma?'],
      ['e2', 'd2', 'NO', 'endpoint', 'Manage benign/inadequate sample; repeat hysteroscopy-directed biopsy if bleeding persists'],
      ['a3', 'd2', 'YES', 'assess', 'Grade, myometrial invasion, LVSI; MMR IHC, p53 IHC, POLE, ER; HER2 if aggressive'],
      ['a4', 'a3', '', 'action', 'Selective MRI/CT staging; assign FIGO 2023 stage and ESGO risk group'],
      ['e3', 'a4', '', 'endpoint', 'Surgery (total hysterectomy + BSO, sentinel node mapping) then risk- and molecular-adapted adjuvant therapy'],
    ]),
  ],
  '05': [
    fc('Molecular work-up of endometrial carcinoma', [
      ['s', null, '', 'start', 'Endometrial carcinoma confirmed on histology'],
      ['a1', 's', '', 'assess', 'Universal MMR immunohistochemistry (MLH1, PMS2, MSH2, MSH6)'],
      ['d1', 'a1', '', 'decision', 'MLH1/PMS2 loss?'],
      ['d2', 'd1', 'YES', 'decision', 'MLH1 promoter hypermethylation?'],
      ['e1', 'd2', 'YES', 'endpoint', 'Sporadic MLH1 silencing: integrate with POLE, p53, ER and clinicopathological risk'],
      ['e2', 'd2', 'NO', 'endpoint', 'Suspected Lynch syndrome: genetic counselling and germline testing'],
      ['d3', 'd1', 'NO', 'decision', 'MSH2/MSH6 loss?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Suspected Lynch syndrome: genetic counselling and germline evaluation'],
      ['a2', 'd3', 'NO', 'assess', 'MMR intact: test POLE, p53, ER; HER2 in advanced/recurrent p53-abnormal, serous or carcinosarcoma'],
      ['e4', 'a2', '', 'endpoint', 'Integrate molecular group with FIGO 2023 stage, histology, grade, invasion, LVSI and nodes to assign ESGO risk and adjuvant therapy'],
    ]),
  ],
  '06': [
    fc('WHO 2026 HPV-positive screening and management by programme capacity', [
      ['s', null, '', 'start', 'HPV DNA primary screening positive (carcinogenic HPV detected)'],
      ['d1', 's', '', 'decision', 'Woman living with HIV?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Start screening at age 25; repeat every 3–5 years; treat HSIL per programme'],
      ['d2', 'd1', 'NO', 'decision', 'Programme follow-up completion ≥60% at every step?'],
      ['a1', 'd2', 'YES', 'assess', 'Extended genotyping: 1a HPV16; 1b HPV18/45; 1c 31/33/35/52/58; 1d 39/51/56/59'],
      ['e2', 'a1', '', 'endpoint', 'Treat groups 1a, 1b and 1c; triage group 1d per programme'],
      ['e3', 'd2', 'NO', 'endpoint', 'Simpler screen-and-treat: treat all carcinogenic HPV-positive women or groups 1a/1b directly'],
      ['a2', 'e2', '', 'action', 'Confirm histology before treatment; exclude invasion; treat HSIL by ablation or excision'],
    ]),
  ],
  '07': [
    fc('Risk-based colposcopy decision', [
      ['s', null, '', 'start', 'Abnormal cervical screening test or risk-based colposcopy referral'],
      ['a1', 's', '', 'assess', 'Estimate immediate CIN3+ risk from current result and prior history'],
      ['d1', 'a1', '', 'decision', 'Immediate CIN3+ risk ≥4%?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Colposcopy with directed biopsy of all acetowhite areas; ECC if indicated; avoid random biopsy'],
      ['a2', 'd1', 'NO', 'assess', 'Use 5-year CIN3+ risk for surveillance: ≥0.55% at 1 year; 0.15–<0.55% at 3 years; <0.15% routine 5-year screening'],
      ['d2', 'a2', '', 'decision', 'Lowest-risk group (no HSIL cytology, no HPV16/18, normal colposcopy, fully visualised SCJ)?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Surveillance by risk; colposcopy with directed biopsy if risk rises'],
      ['e3', 'd2', 'NO', 'endpoint', 'Colposcopy with targeted biopsy; if invasion suspected, refer for excision'],
    ]),
  ],
  '08': [
    fc('HPV vaccination decision: ask three questions first', [
      ['s', null, '', 'start', 'Person asks about HPV vaccination'],
      ['d1', 's', '', 'decision', 'Contraindication (severe allergic reaction to previous dose or vaccine component)?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Do not vaccinate; document allergy; refer per local protocol'],
      ['a1', 'd1', 'NO', 'assess', 'Establish immune status, age at first dose/current age and guideline date'],
      ['a2', 'a1', '', 'action', 'Counsel: prophylactic only; no clearance of existing HPV; pregnancy precaution; screening must continue'],
      ['d2', 'a2', '', 'decision', 'Immunocompromised or living with HIV?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Minimum 2 doses; give 3 where feasible; never assume a single dose'],
      ['d3', 'd2', 'NO', 'decision', 'Age 9–14 years and immunocompetent?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Single dose is most efficient (October 2026 SAGE)'],
      ['e4', 'd3', 'NO', 'endpoint', 'Age 15–30: single dose can be used; otherwise complete schedule'],
    ]),
  ],
  '09': [
    fc('Primary HPV screening and triage', [
      ['s', null, '', 'start', 'Eligible for cervical screening'],
      ['a1', 's', '', 'assess', 'Primary HPV DNA test (validated; self-sampling acceptable)'],
      ['d1', 'a1', '', 'decision', 'HPV negative?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Return to national routine screening interval'],
      ['d2', 'd1', 'NO', 'decision', 'HPV16 or HPV18/45 positive?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Colposcopy with directed biopsy even if cytology NILM; reflex cytology must not delay referral'],
      ['a2', 'd2', 'NO', 'assess', 'Reflex liquid-based cytology or programme triage test'],
      ['d3', 'a2', '', 'decision', 'Cytology HSIL, ASC-H or AGC?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Colposcopy with directed biopsy ± endocervical sampling; treat per histology'],
      ['d4', 'd3', 'NO', 'decision', 'Persistent HPV at programme interval?'],
      ['e4', 'd4', 'YES', 'endpoint', 'Colposcopy/biopsy; manage CIN1, CIN2/3 or AIS per pathway'],
      ['e5', 'd4', 'NO', 'endpoint', 'Continue programme; repeat HPV at national interval'],
    ]),
  ],
  '10': [
    fc('Ablative versus excisional treatment decision', [
      ['s', null, '', 'start', 'Histology CIN2+ or lesion requiring treatment; review cytology and colposcopy'],
      ['d1', 's', '', 'decision', 'Invasive cancer or glandular disease suspected?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Diagnostic excision (cold-knife cone preferred for AIS) or referral; never ablate'],
      ['d2', 'd1', 'NO', 'decision', 'Whole lesion and Type 1 transformation zone fully visible, with no endocervical extension?'],
      ['a1', 'd2', 'YES', 'action', 'Ablation eligible: cryotherapy, thermal ablation or CO2 laser; confirm probe covers lesion and TZ'],
      ['e2', 'a1', '', 'endpoint', 'HPV-based test of cure and surveillance regardless of modality'],
      ['a2', 'd2', 'NO', 'action', 'Excision: LLETZ or cone; not routine ablation'],
      ['e3', 'a2', '', 'endpoint', 'HPV-based test of cure and surveillance regardless of modality'],
    ]),
  ],
  '11': [
    fc('Integrating palliative care and stepwise analgesia', [
      ['s', null, '', 'start', 'Advanced or incurable gynaecological cancer'],
      ['a1', 's', '', 'assess', 'Integrate palliative care early alongside surgery, chemotherapy and radiotherapy; assess symptoms (ESAS-r) and goals of care'],
      ['d1', 'a1', '', 'decision', 'Red flag (cord compression, fracture, obstruction, sepsis, metabolic crisis)?'],
      ['e1', 'd1', 'YES', 'emergency', 'Urgent assessment and targeted investigation; do not rely on symptom tools alone'],
      ['a2', 'd1', 'NO', 'assess', 'Identify pain mechanism (nociceptive, neuropathic or mixed); screen for opioid risk and constipation'],
      ['a3', 'a2', '', 'action', 'Follow the analgesic ladder: paracetamol/NSAID → weak opioid → strong opioid; prescribe laxatives with opioids; add co-analgesics'],
      ['e2', 'a3', '', 'endpoint', 'Reassess at a defined interval; titrate, convert or refer to specialist palliative care; shift to comfort-focused care at end of life'],
    ]),
  ],
  '12': [
    fc('Patient-initiated follow-up (PIFU) eligibility and safety net', [
      ['s', null, '', 'start', 'Patient has completed primary treatment for gynaecological cancer'],
      ['d1', 's', '', 'decision', 'Clinically well, no active/maintenance treatment and no toxicity needing scheduled review?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Not suitable for PIFU: continue scheduled specialist review (e.g. vulvar cancer, high/uncertain risk, trial follow-up)'],
      ['d2', 'd1', 'YES', 'decision', 'Patient can recognise warning symptoms, communicate concerns and access the service?'],
      ['e2', 'd2', 'NO', 'endpoint', 'Not PIFU: scheduled review or supported pathway with assistance'],
      ['a1', 'd2', 'YES', 'action', 'Shared decision-making: explain the pathway and confirm the patient agrees'],
      ['e3', 'a1', '', 'endpoint', 'PIFU with safety net: named contact, written symptom list, response-time expectation and rapid re-entry'],
      ['a2', 'e3', '', 'assess', 'Patient contacts team with symptom or concern: triage by named oncology team; examine and arrange targeted tests if indicated'],
    ]),
  ],
  '13': [
    fc('Initial assessment of a postmenopausal ovarian cyst', [
      ['s', null, '', 'start', 'Postmenopausal woman with an ovarian cyst on imaging'],
      ['a1', 's', '', 'assess', 'History, examination, transvaginal ultrasound and CA-125; record morphology, size, symptoms and menopausal status'],
      ['d1', 'a1', '', 'decision', 'Asymptomatic, unilateral, unilocular simple cyst?'],
      ['d2', 'd1', 'YES', 'decision', 'Size ≤3 cm?'],
      ['e1', 'd2', 'YES', 'endpoint', 'No routine follow-up required (RCOG GTG 34, December 2025 amendment); safety-net advice'],
      ['e2', 'd2', 'NO', 'endpoint', 'Manage by size-based conservative pathway with imaging review'],
      ['a2', 'd1', 'NO', 'assess', 'Complex or symptomatic mass: calculate RMI I = U × M × CA-125'],
      ['d3', 'a2', '', 'decision', 'RMI I ≥200?'],
      ['e3', 'd3', 'YES', 'emergency', 'CT abdomen/pelvis; refer to gynaecological oncology MDT; avoid unplanned surgery'],
      ['e4', 'd3', 'NO', 'endpoint', 'Surgical or specialist evaluation according to symptoms and morphology'],
    ]),
  ],
  '14': [
    fc('OHSS diagnosis, severity grading and setting of care', [
      ['s', null, '', 'start', 'Woman after ovarian stimulation with pain, bloating, distension, vomiting, reduced urine or breathlessness'],
      ['a1', 's', '', 'assess', 'Record trigger date/type, follicle count and pregnancy status; examine haemodynamics, girth and ascites; FBC, U&E, LFT, coagulation, CRP; urine output; ultrasound'],
      ['d1', 'a1', '', 'decision', 'Severe pain or acute deterioration?'],
      ['e1', 'd1', 'YES', 'emergency', 'Exclude torsion, ruptured cyst, ectopic pregnancy and infection; urgent surgical assessment'],
      ['d2', 'd1', 'NO', 'decision', 'Severe/critical features (Hct >0.45, Na <135, oliguria, thrombosis, ARDS or anuria)?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Admit: IV fluids, serial haematocrit and electrolytes, VTE prophylaxis, analgesia/antiemesis, paracentesis; critical care if organ failure'],
      ['d3', 'd2', 'NO', 'decision', 'Mild or moderate, stable, controlled pain, adequate oral intake and reliable follow-up?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Outpatient: paracetamol, antiemetics, drink to thirst, review every 2–3 days with written return advice'],
      ['e4', 'd3', 'NO', 'endpoint', 'Admit for supportive care and monitoring'],
    ]),
  ],
  '15': [
    fc('Diagnosis and immediate management of suspected umbilical cord prolapse', [
      ['s', null, '', 'start', 'Sudden fetal bradycardia or recurrent variable decelerations after rupture of membranes'],
      ['a1', 's', '', 'emergency', 'Call for help; continuous CTG; immediate speculum and digital vaginal examination'],
      ['d1', 'a1', '', 'decision', 'Cord visible or palpable?'],
      ['e1', 'd1', 'NO', 'emergency', 'Suspected occult prolapse: manage as emergency if trace is abnormal; re-examine as needed'],
      ['a2', 'd1', 'YES', 'action', 'Confirmed cord prolapse: elevate presenting part, knee-chest or head-down lateral position, consider bladder fill; never replace the cord'],
      ['d2', 'a2', '', 'decision', 'Vaginal birth imminent and safe?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Prepare for immediate vaginal birth only if it can be completed quickly and safely'],
      ['e3', 'd2', 'NO', 'emergency', 'Caesarean: Category 1 (aim ≤30 min) for pathological trace; Category 2 for suspicious trace'],
      ['e4', 'e3', '', 'endpoint', 'Neonatal resuscitation team present; paired cord gases; document, debrief and incident report'],
    ]),
  ],
  '16': [
    fc('Eligibility and decision to give antenatal corticosteroids', [
      ['s', null, '', 'start', 'Woman with possible preterm birth'],
      ['a1', 's', '', 'assess', 'Confirm gestational age and estimate likelihood of birth within 7 days'],
      ['d1', 'a1', '', 'decision', 'Gestation 24+0 to 34+6 weeks and preterm birth anticipated?'],
      ['a2', 'd1', 'YES', 'action', 'Offer ACS: betamethasone 12 mg IM ×2 24 h apart OR dexamethasone 6 mg IM 12-hourly ×4 (total 24 mg); do not double for twins'],
      ['e1', 'a2', '', 'endpoint', 'Monitor glucose, BP/fluid balance and fetal status; inform neonatal team; never delay indicated birth to complete the course'],
      ['d2', 'd1', 'NO', 'decision', 'Gestation 35+0 to 36+6 weeks and birth within 7 days likely?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Individualised shared decision: discuss late-preterm benefits and risks; document and reassess'],
      ['d3', 'd2', 'NO', 'decision', 'Planned caesarean at 37+0 to 38+6 weeks?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Not routine: discuss potential benefits and risks'],
      ['e4', 'd3', 'NO', 'endpoint', 'Withhold ACS; reassess if the clinical situation changes'],
    ]),
  ],
  '17': [
    fc('Strategy selection and indication for intrapartum GBS prophylaxis', [
      ['s', null, '', 'start', 'Woman in labour, with ruptured membranes, or planned preterm birth'],
      ['d1', 's', '', 'decision', 'Pre-labour caesarean with intact membranes?'],
      ['e1', 'd1', 'YES', 'endpoint', 'No GBS-specific intrapartum prophylaxis; give routine surgical prophylaxis'],
      ['a1', 'd1', 'NO', 'assess', 'Check pathway and indications: previous GBS baby, positive culture, GBS bacteriuria, preterm labour <37 weeks, temperature ≥38°C, suspected chorioamnionitis, prolonged rupture of membranes'],
      ['d2', 'a1', '', 'decision', 'Any GBS indication present?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Start intrapartum prophylaxis as soon as possible (benzylpenicillin first-line); do not delay indicated birth to complete 4 hours'],
      ['e3', 'd2', 'NO', 'endpoint', 'No GBS-specific prophylaxis; continue routine observation and care'],
      ['a2', 'e2', '', 'action', 'Inform neonatal team; observe baby for warning signs and follow local early-onset infection pathway'],
      ['a3', 'e3', '', 'assess', 'ACOG pathway: universal rectovaginal culture at 36 0/7–37 6/7 weeks; positive culture or risk factor → prophylaxis'],
    ]),
  ],
  '18': [
    fc('Second-stage decision and prerequisites for assisted vaginal birth', [
      ['s', null, '', 'start', 'Second-stage delay or suspected fetal compromise'],
      ['d1', 's', '', 'decision', 'Is vaginal birth achievable more safely and promptly than caesarean, with a skilled operator?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Consider caesarean birth without instrument attempt'],
      ['a1', 'd1', 'YES', 'assess', 'Confirm prerequisites: full dilatation, ruptured membranes, engaged head, exact station/position, adequate pelvis, empty bladder, consent, analgesia, instrument, assistant, neonatal team, theatre backup'],
      ['d2', 'a1', '', 'decision', 'All prerequisites met?'],
      ['e2', 'd2', 'NO', 'endpoint', 'Reconsider route of birth or obtain senior help; do not attempt an unsafe instrumental birth'],
      ['a2', 'd2', 'YES', 'action', 'Choose vacuum or forceps; agree a stop rule and proceed with gentle traction'],
      ['e3', 'a2', '', 'endpoint', 'If not delivered by the stop rule or concern arises: abandon, reassess and proceed to caesarean; document perineal trauma'],
    ]),
  ],
  '19': [
    fc('Antenatal ART initiation and monitoring', [
      ['s', null, '', 'start', 'Confirmed maternal HIV in pregnancy'],
      ['a1', 's', '', 'assess', 'Review ART history, adherence and resistance; baseline HIV RNA, CD4, renal/liver function; screen HBV, HCV, STIs and TB'],
      ['a2', 'a1', '', 'action', 'Start ART as soon as possible (ideally by 18–20 weeks, no later than 24 weeks): dolutegravir + FTC/TDF (or FTC/TAF if renal/bone concerns); continue effective existing ART'],
      ['a3', 'a2', '', 'assess', 'Check HIV RNA about 2 weeks after start/switch, then monthly until undetectable; once suppressed, every 2 months, at 36 weeks and at delivery'],
      ['d1', 'a3', '', 'decision', 'Viral load at 36 weeks <50 copies/mL?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Plan vaginal birth (or caesarean for obstetric indication); continue ART'],
      ['d2', 'd1', 'NO', 'decision', 'Viral load 50–399 copies/mL?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Planned caesarean after individualised discussion; take account of trend, ART duration, adherence and obstetric factors'],
      ['d3', 'd2', 'NO', 'endpoint', 'Viral load ≥400 copies/mL: recommend caesarean; give intrapartum IV zidovudine if >1,000 copies/mL; high-risk neonatal prophylaxis'],
    ]),
  ],
  '20': [
    fc('Antenatal hepatitis B screening and triple-panel interpretation', [
      ['s', null, '', 'start', 'Pregnant woman at first antenatal visit'],
      ['a1', 's', '', 'assess', 'Request HBsAg (universal screening), anti-HBs and total anti-HBc; interpret the triple panel'],
      ['d1', 'a1', '', 'decision', 'HBsAg positive?'],
      ['a2', 'd1', 'YES', 'assess', 'Assess HBV DNA, transaminases and liver disease; refer to hepatology; screen for HIV, HCV and HDV'],
      ['d2', 'a2', '', 'decision', 'HBV DNA >200,000 IU/mL?'],
      ['a3', 'd2', 'YES', 'action', 'Start tenofovir in third trimester (from about 28–32 weeks) and continue as indicated'],
      ['e1', 'a3', '', 'endpoint', 'Neonate: HBIG and hepatitis B vaccine within 12 hours at separate sites; complete vaccine schedule and check serology'],
      ['e2', 'd2', 'NO', 'endpoint', 'Neonate: HBIG and vaccine within 12 hours; maternal monitoring and treatment by hepatology criteria'],
      ['d3', 'd1', 'NO', 'decision', 'Susceptible (HBsAg−, anti-HBs−, anti-HBc−)?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Offer vaccination and prevention advice'],
      ['e4', 'd3', 'NO', 'endpoint', 'Immune from past infection or vaccination; no specific action'],
    ]),
  ],
  '21': [
    fc('Lineage-first approach to a uterine tumour', [
      ['s', null, '', 'start', 'Uterine tumour on histopathology'],
      ['a1', 's', '', 'assess', 'Assign lineage from morphology: epithelial, smooth muscle, endometrial stroma, biphasic or sarcomatous'],
      ['d1', 'a1', '', 'decision', 'Epithelial?'],
      ['a2', 'd1', 'YES', 'action', 'Assess architecture, non-squamous solid growth, cytology and risk factors; grade endometrioid tumours'],
      ['e1', 'a2', '', 'endpoint', 'Integrate with FIGO stage, LVSI and molecular group; refer to endometrial cancer pathway'],
      ['d2', 'd1', 'NO', 'decision', 'Smooth muscle?'],
      ['a3', 'd2', 'YES', 'action', 'Assess atypia, coagulative tumour-cell necrosis and mitoses; examine margins'],
      ['e2', 'a3', '', 'endpoint', 'Diagnose benign variant, leiomyosarcoma or STUMP; correlate IHC and molecular tests only where they resolve a differential'],
      ['d3', 'd2', 'NO', 'decision', 'Endometrial stromal?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Assess margins, vascular invasion and molecular group: stromal nodule, LG-ESS or HG-ESS'],
      ['e4', 'd3', 'NO', 'endpoint', 'Biphasic lesion: classify epithelial–stromal vs epithelial–sarcomatous (carcinosarcoma); discuss at MDT'],
    ]),
  ],
  '22': [
    fc('Major pelvic vascular injury during gynaecological oncology surgery', [
      ['s', null, '', 'start', 'Sudden major pelvic haemorrhage during gynaecological oncology surgery'],
      ['a1', 's', '', 'emergency', 'Announce injury; call senior surgeon, anaesthetist and vascular surgeon early'],
      ['a2', 'a1', '', 'action', 'Apply direct pressure; do not clamp blindly in the retroperitoneum'],
      ['d1', 'a2', '', 'decision', 'Haemodynamically unstable or ongoing major bleeding?'],
      ['e1', 'd1', 'YES', 'emergency', 'Activate massive haemorrhage protocol: large-bore access, blood products, coagulation support, warming and calcium monitoring'],
      ['a3', 'e1', '', 'action', 'Obtain controlled proximal and distal vascular control; definitive repair by experienced vascular surgeon'],
      ['e2', 'a3', '', 'endpoint', 'Reassess distal perfusion, haemostasis and associated ureteric or bowel injury; document'],
      ['a4', 'd1', 'NO', 'action', 'Obtain controlled proximal and distal vascular control; definitive repair by experienced surgeon'],
      ['e3', 'a4', '', 'endpoint', 'Reassess distal perfusion, haemostasis and associated ureteric or bowel injury; document'],
    ]),
  ],
  '23': [
    fc('Diagnostic approach to chronic pelvic pain', [
      ['s', null, '', 'start', 'Woman with pelvic or lower abdominal pain'],
      ['d1', 's', '', 'decision', 'Pain persistent or recurrent for ≥6 months and not exclusively related to menstruation, intercourse or pregnancy?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Consider acute or recurrent cause (dysmenorrhoea, ectopic pregnancy, torsion, PID); manage accordingly'],
      ['a1', 'd1', 'YES', 'assess', 'Screen for red flags: acute severe pain, pregnancy possibility, fever/sepsis, palpable mass, postmenopausal bleeding, weight loss, haematuria, rectal bleeding'],
      ['d2', 'a1', '', 'decision', 'Any red flag?'],
      ['e2', 'd2', 'YES', 'emergency', 'Urgent pathway: investigate for emergency or malignancy; do not use the routine CPP pathway'],
      ['a2', 'd2', 'NO', 'assess', 'Structured history and trauma-informed examination; map mechanisms: visceral, somatic/musculoskeletal, neuropathic, nociplastic'],
      ['a3', 'a2', '', 'action', 'Targeted tests only to answer a clinical question: pregnancy test, urinalysis, TVS first line; MRI or cystoscopy only if indicated'],
      ['e3', 'a3', '', 'endpoint', 'Mechanism-based multidisciplinary management; laparoscopy only if clearly indicated; reassess if a new red flag or indication appears'],
    ]),
  ],
  '24': [
    fc('Diagnosis and confirmation of premenstrual symptoms', [
      ['s', null, '', 'start', 'Woman reports recurrent premenstrual symptoms'],
      ['d1', 's', '', 'decision', 'Symptoms in luteal phase, improving during/shortly after menses, with a clear or relative symptom-free follicular interval?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Consider PME or another disorder (depression, anxiety, thyroid, anaemia, endometriosis, perimenopause, sleep); investigate accordingly'],
      ['a1', 'd1', 'YES', 'action', 'Prospective daily symptom diary (e.g. DRS) for at least 2 cycles; record bleeding, severity, function, medication and life events'],
      ['d2', 'a1', '', 'decision', 'Pattern confirmed in at least 2 cycles?'],
      ['e2', 'd2', 'NO', 'endpoint', 'Continue the diary for another cycle and reconsider the pattern'],
      ['e3', 'd2', 'YES', 'endpoint', 'Classify PMS, ISPMD Core PMD, PMDD or PME; screen for suicidality and bipolar disorder before SSRIs; start stepwise management'],
    ]),
  ],
  '25': [
    fc('Recognition and stepwise management of shoulder dystocia', [
      ['s', null, '', 'start', 'Fetal head delivered; gentle axial traction applied'],
      ['d1', 's', '', 'decision', 'Do the shoulders deliver?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Normal shoulder birth; routine care'],
      ['e2', 'd1', 'NO', 'emergency', 'Call for help; note the time; ask mother to stop pushing; avoid fundal pressure and excessive neck traction'],
      ['a1', 'e2', '', 'action', 'First-line: McRoberts manoeuvre + suprapubic pressure'],
      ['d2', 'a1', '', 'decision', 'Shoulders delivered?'],
      ['e3', 'd2', 'YES', 'endpoint', 'Delivered: post-event care, neonatal and maternal assessment, document and debrief'],
      ['a2', 'd2', 'NO', 'action', 'Second-line: internal rotational manoeuvres (Rubin/Woods); episiotomy only if access is limited'],
      ['d3', 'a2', '', 'decision', 'Shoulders delivered?'],
      ['e4', 'd3', 'YES', 'endpoint', 'Delivered: post-event care, neonatal and maternal assessment, document and debrief'],
      ['a3', 'd3', 'NO', 'action', 'Deliver the posterior arm; consider all-fours if safe; assemble senior obstetric, anaesthetic and theatre teams'],
      ['d4', 'a3', '', 'decision', 'Shoulders delivered?'],
      ['e5', 'd4', 'YES', 'endpoint', 'Delivered: post-event care, neonatal and maternal assessment, document and debrief'],
      ['e6', 'd4', 'NO', 'emergency', 'Last-resort options: Zavanelli + immediate caesarean, cleidotomy or symphysiotomy; deliver, resuscitate and document'],
    ]),
  ],
  '26': [
    fc('Breech presentation and external cephalic version decision', [
      ['s', null, '', 'start', 'Breech presentation suspected or confirmed by ultrasound'],
      ['d1', 's', '', 'decision', 'Before 36 weeks, uncomplicated singleton?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Spontaneous version likely; ECV not routine before 36 weeks'],
      ['a1', 'd1', 'NO', 'assess', 'Confirm singleton and lie by ultrasound; ECV from 36+0 weeks (nulliparous) or 37+0 weeks (multiparous)'],
      ['d2', 'a1', '', 'decision', 'Any contraindication (placenta praevia, non-reassuring fetus, abruption, ruptured membranes, severe pre-eclampsia, major anomaly, multiple pregnancy, refusal)?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Do not attempt ECV; manage the condition and plan mode of birth'],
      ['a2', 'd2', 'NO', 'action', 'Informed consent; CTG; consider tocolysis; ultrasound-guided ECV with fetal heart monitoring'],
      ['d3', 'a2', '', 'decision', 'Version successful?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Post-ECV CTG, presentation check, anti-D if indicated; return precautions'],
      ['e4', 'd3', 'NO', 'endpoint', 'Failed ECV: persistent breech — discuss vaginal breech birth vs elective caesarean and arrange post-ECV monitoring'],
    ]),
  ],
  '27': [
    fc('Preconception and antenatal care in obesity', [
      ['s', null, '', 'start', 'Woman with BMI ≥30 planning pregnancy or at booking'],
      ['a1', 's', '', 'action', 'Preconception: optimise metabolic health, BP, diabetes and medicines; folic acid 5 mg daily; avoid crash diets and weight-loss medicines'],
      ['a2', 'a1', '', 'assess', 'Booking: BMI, BP, diabetes/GDM screening, VTE risk, pre-eclampsia risk, sleep apnoea, mobility and anaesthetic review'],
      ['d1', 'a2', '', 'decision', 'Additional risk factors or BMI ≥40?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Individualised plan: aspirin if pre-eclampsia risk profile indicates, LMWH if VTE risk score indicates, early anaesthetic review; document and reassess'],
      ['e2', 'd1', 'NO', 'endpoint', 'Routine antenatal care with growth assessment as clinically indicated; repeat VTE risk assessment if circumstances change'],
    ]),
  ],
  '28': [
    fc('Diagnosis and management of a breast lump in pregnancy or postpartum', [
      ['s', null, '', 'start', 'Pregnant or postpartum woman with a breast lump or concern'],
      ['a1', 's', '', 'assess', 'History and examination of both breasts and axillae; assess suspicious features (persistent lump, skin/nipple change, bloody discharge, axillary mass)'],
      ['a2', 'a1', '', 'action', 'Breast ultrasound first-line to assess the lesion and guide biopsy'],
      ['d1', 'a2', '', 'decision', 'Is tissue diagnosis required?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Reassess and manage the specific benign or imaging finding'],
      ['a3', 'd1', 'YES', 'action', 'Core needle biopsy: histology + ER/PR/HER2; avoid gadolinium MRI unless compelling specialist indication'],
      ['e2', 'a3', '', 'endpoint', 'Confirmed cancer: stage with imaging tailored to symptoms; refer to breast and obstetric multidisciplinary team'],
      ['a4', 'e2', '', 'action', 'Treatment by gestation: surgery possible in any trimester; chemotherapy timed to allow recovery before delivery; radiotherapy deferred postpartum; avoid tamoxifen and trastuzumab in pregnancy'],
    ]),
  ],
  '29': [
    fc('Diagnostic approach to suspected bladder pain syndrome', [
      ['s', null, '', 'start', 'Suprapubic, pelvic, urethral or perineal pain/pressure related to bladder filling, with frequency, urgency or nocturia'],
      ['d1', 's', '', 'decision', 'Duration meets framework (AUA >6 weeks or ESSIC ≥6 months)?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Symptoms too short for BPS: reassess and exclude infection and other causes'],
      ['a1', 'd1', 'YES', 'assess', 'Urinalysis and urine culture; screen for red flags (visible or persistent microscopic haematuria, fever, weight loss, new mass, neurological symptoms)'],
      ['d2', 'a1', '', 'decision', 'Red flag or infection present?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Investigate and treat the cause; refer appropriately; reassess if symptoms persist'],
      ['e3', 'd2', 'NO', 'endpoint', 'Diagnosis of BPS (clinical, diagnosis of exclusion); document framework used; begin stepwise multimodal management'],
    ]),
  ],
  '30': [
    fc('Preconception and early-pregnancy cardiovascular risk classification', [
      ['s', null, '', 'start', 'Woman of childbearing age with known or suspected cardiovascular disease'],
      ['a1', 's', '', 'assess', 'Preconception/early pregnancy: history, ECG, echocardiography, BNP/NT-proBNP if HF suspected, aortic imaging if aortopathy; assign mWHO 2.0 class'],
      ['d1', 'a1', '', 'decision', 'mWHO class I or II?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Local hospital delivery; routine shared care with cardiology as indicated'],
      ['d2', 'd1', 'NO', 'decision', 'mWHO class II-III or III?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Pregnancy Heart Team counselling and expert-centre care; individualised surveillance schedule'],
      ['e3', 'd2', 'NO', 'emergency', 'mWHO class IV: Pregnancy Heart Team counselling on continuing vs termination with psychological support; if continuing, expert-centre care'],
      ['a2', 'e3', '', 'action', 'Document care plan: surveillance, medications, delivery location/timing, anticoagulation and postpartum review'],
    ]),
  ],
  '31': [
    fc('Preconception and early-pregnancy heart failure decision pathway', [
      ['s', null, '', 'start', 'Woman with known heart failure, or symptoms suggesting HF in pregnancy or postpartum'],
      ['a1', 's', '', 'assess', 'Preconception/early pregnancy risk assessment for all known HF: categorise risk and identify maternal and perinatal risks'],
      ['d1', 'a1', '', 'decision', 'Severe pulmonary hypertension or severe LV dysfunction (EF <30%)?'],
      ['e1', 'd1', 'YES', 'emergency', 'Offer abortion care; if continuing, manage in a specialised centre with the Pregnancy Heart Team'],
      ['a2', 'd1', 'NO', 'action', 'Multidisciplinary care: treat and monitor as HFrEF; stop SGLT2 inhibitors, spironolactone, ACE inhibitors, ARBs and ARNI in pregnancy and use safer alternatives'],
      ['d2', 'a2', '', 'decision', 'Prior peripartum cardiomyopathy?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Individualise future pregnancy decisions; counsel on recurrence risk and severity even if HF resolved'],
      ['e3', 'd2', 'NO', 'endpoint', 'Continue risk-based multidisciplinary care; document plan for surveillance, delivery and postpartum monitoring'],
    ]),
  ],
  '32': [
    fc('Risk screening, classification and place of care in pregnancy and heart disease', [
      ['s', null, '', 'start', 'All pregnant and postpartum women'],
      ['a1', 's', '', 'assess', 'Screen for cardiovascular symptoms and signs using a structured checklist (California/CMQCC toolkit)'],
      ['d1', 'a1', '', 'decision', 'Known or suspected cardiovascular disease?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Routine antenatal and postpartum care'],
      ['a2', 'd1', 'YES', 'assess', 'Assign mWHO class; arrange investigations by lesion (ECG, echo, BNP/NT-proBNP, aortic imaging); refer to Pregnancy Heart Team'],
      ['d2', 'a2', '', 'decision', 'Contraindicated lesion (EF <30%, NYHA III–IV, severe stenosis, Marfan aorta >45 mm, bicuspid aorta >50 mm, severe PAH)?'],
      ['e2', 'd2', 'YES', 'emergency', 'Avoid pregnancy or consider termination (Level B); specialist centre with cardiac surgery, pulmonary hypertension, VAD and ECMO support'],
      ['e3', 'd2', 'NO', 'endpoint', 'Risk-appropriate cardiology surveillance and planned delivery with the Pregnancy Heart Team'],
      ['a3', 'e3', '', 'action', 'Document plan for pregnancy, delivery and postpartum; review at each trimester'],
    ]),
  ],
  '33': [
    fc('Screening, diagnosis and treatment of anemia in pregnancy', [
      ['s', null, '', 'start', 'Pregnant woman at booking'],
      ['a1', 's', '', 'assess', 'Full blood count and haemoglobin electrophoresis'],
      ['d1', 'a1', '', 'decision', 'Haemoglobin <11.0 g/dL?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Continue routine care; repeat full blood count at 28 weeks'],
      ['a2', 'd1', 'YES', 'assess', 'Classify severity (mild 10.0–10.9; moderate 7.0–9.9; severe <7.0 g/dL); check serum ferritin (<30 µg/L = iron deficiency)'],
      ['d2', 'a2', '', 'decision', 'Ferritin <30 µg/L or presumed iron deficiency?'],
      ['e2', 'd2', 'NO', 'endpoint', 'Check ferritin and investigate other causes (haemoglobinopathy, B12/folate deficiency, blood loss); treat the cause and repeat FBC at 28 weeks'],
      ['a3', 'd2', 'YES', 'action', 'Oral iron 60–120 mg/day; reassess haemoglobin at 2 weeks (expect a rise ≥1 g/dL)'],
      ['d3', 'a3', '', 'decision', 'Response at 2 weeks?'],
      ['e3', 'd3', 'YES', 'endpoint', 'Continue oral iron until Hb ≥11 g/dL, then 30–60 mg/day for ≥3 months (longer postpartum)'],
      ['e4', 'd3', 'NO', 'endpoint', 'Parenteral iron after the first trimester, or transfuse if severe, symptomatic, near term or bleeding; investigate malabsorption/non-compliance'],
    ]),
  ],
  '34': [
    fc('Every contact with a woman of reproductive age (preconception preterm birth prevention)', [
      ['s', null, '', 'start', 'Woman of reproductive age at any health contact'],
      ['a1', 's', '', 'assess', 'Ask about reproductive plans and offer preconception information (not only if planning within 6 months)'],
      ['a2', 'a1', '', 'action', 'Screen domains: age, mental health, nutrition, social/environmental, obstetric/gynaecology, lifestyle, medical, infections'],
      ['d1', 'a2', '', 'decision', 'Any risk identified?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Promote health: folic acid, diet, immunisation and pre-pregnancy advice'],
      ['d2', 'd1', 'YES', 'decision', 'Can the risk be modified preconceptionally?'],
      ['a3', 'd2', 'YES', 'action', 'Intervene: folic acid, immunisation, change medicines, stop smoking, weight loss, treat infection, iron'],
      ['e2', 'a3', '', 'endpoint', 'Document plan; arrange follow-up and next-pregnancy surveillance (e.g. cervical length, aspirin if indicated)'],
      ['e3', 'd2', 'NO', 'endpoint', 'Refer to interdisciplinary team (MFM, endocrinology, haematology, mental health, social work) and plan surveillance'],
    ]),
  ],
  '35': [
    fc('The preconception care process (SSGO)', [
      ['s', null, '', 'start', 'Woman of reproductive age'],
      ['a1', 's', '', 'assess', 'Ask: "Would you like to get pregnant in the coming year?" (almost half of pregnancies are unplanned)'],
      ['a2', 'a1', '', 'action', 'Evaluate general health and risks: age/fertility, BMI, BP, chronic disease, thyroid, glucose, medicines, mental health, nutrition, substances, infections, obstetric/gynaecological and family history, psychosocial/occupational'],
      ['d1', 'a2', '', 'decision', 'Any risk identified?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Promote preconception health; document advice and follow up'],
      ['a3', 'd1', 'YES', 'action', 'Optimise: chronic disease, nutrition, activity, substances; start interventions early (weeks to months of lead time)'],
      ['e2', 'a3', '', 'endpoint', 'Plan pregnancy intentionally; refer interdisciplinary as needed'],
    ]),
  ],
  '36': [
    fc('Triage and admission for suspected labour', [
      ['s', null, '', 'start', 'Pregnant woman with contractions, fluid loss, bleeding or pain'],
      ['a1', 's', '', 'assess', 'Maternal vital signs, fetal heart rate/CTG; review chart, comorbidities and GBS status'],
      ['d1', 'a1', '', 'decision', 'Warning sign (bleeding, acute abdominal pain, fever ≥38°C, abnormal vitals, abnormal FHR)?'],
      ['e1', 'd1', 'YES', 'emergency', 'Urgent evaluation and resuscitation; exclude praevia, abruption, rupture and cord prolapse'],
      ['a2', 'd1', 'NO', 'assess', 'History and sterile speculum examination; exclude placenta praevia before any digital examination'],
      ['d2', 'a2', '', 'decision', 'True labour with cervical change and meeting admission criteria?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Admit: one-to-one support, monitor with WHO Labour Care Guide, intermittent auscultation or CTG, assess progress'],
      ['e3', 'd2', 'NO', 'endpoint', 'Consider false labour or early latent phase: investigate, reassure and give safety-net advice'],
    ]),
  ],
  '37': [
    fc('Risk-based antenatal fetal health surveillance (SOGC 441)', [
      ['s', null, '', 'start', 'Pregnant individual attends prenatal care'],
      ['a1', 's', '', 'assess', 'Review and document prior-pregnancy, fetal, maternal and familial risk factors at the first visit; update each visit'],
      ['d1', 'a1', '', 'decision', 'Any perinatal risk factor identified?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Continue routine prenatal care; advise fetal movement monitoring from 26 weeks'],
      ['a2', 'd1', 'YES', 'action', 'Use non-routine modalities only with a clear indication: NST, BPP/mBPP or Doppler; NST by trained staff; BPP fluid criterion SDP ≥2 cm × 1 cm'],
      ['d2', 'a2', '', 'decision', 'Abnormal finding or new clinical concern?'],
      ['e2', 'd2', 'YES', 'emergency', 'Escalate per local protocol; communicate, document and decide on delivery or transfer'],
      ['e3', 'd2', 'NO', 'endpoint', 'Continue surveillance per local protocol; reassess risk at each visit'],
    ]),
  ],
  '38': [
    fc('Starting and scheduling antenatal fetal surveillance', [
      ['s', null, '', 'start', 'Pregnant individual with a maternal, fetal or obstetric condition'],
      ['a1', 's', '', 'assess', 'Assess cumulative stillbirth risk: incidence >0.8 per 1000 and RR/OR >2.0, or individualised risk factors'],
      ['d1', 'a1', '', 'decision', 'Risk threshold met / surveillance indicated?'],
      ['e1', 'd1', 'NO', 'endpoint', 'Routine antenatal care; no routine non-routine surveillance unless the clinical picture changes'],
      ['a2', 'd1', 'YES', 'action', 'Shared decision on modality, start and frequency (often about 32 weeks; weekly for chronic high-risk, twice weekly or more for rapid deterioration)'],
      ['d2', 'a2', '', 'decision', 'Abnormal result (nonreactive NST, abnormal BPP)?'],
      ['e2', 'd2', 'YES', 'endpoint', 'Escalate: contraction stress test or BPP; treat reversible causes and decide delivery timing'],
      ['e3', 'd2', 'NO', 'endpoint', 'Continue scheduled surveillance; do not repeat for resolved transient indications'],
    ]),
  ],
  '39': [
    fc('Evaluation and management of delayed puberty', [
      ['s', null, '', 'start', 'Suspected delayed puberty: in girls no breast development by 13 years, no menarche by 15 years or more than 3 years from thelarche to menarche; in boys testicular volume <4 mL by 14 years'],
      ['a1', 's', '', 'assess', 'History and examination (growth chart, Tanner stage, testicular volume, family history, anosmia, cryptorchidism, systemic illness); bone age; LH/FSH and sex steroids; add karyotype, coeliac and thyroid tests when indicated'],
      ['d1', 'a1', '', 'decision', 'LH/FSH low or high?'],
      ['a2', 'd1', 'LOW', 'assess', 'Hypogonadotropic: distinguish constitutional delay (CDGP: delayed bone age, family history, downward centile crossing) from CHH (micropenis, cryptorchidism, anosmia; inhibin B low; testicular volume ≤1.1 mL) and functional causes (energy deficit, eating disorder, coeliac disease, thyroid or cortisol disorder)'],
      ['a3', 'd1', 'HIGH', 'assess', 'Hypergonadotropic: consider Turner or Klinefelter syndrome, gonadal dysgenesis, anorchia, POI (FMR1 premutation) or gonadal injury; arrange karyotype and specialist referral'],
      ['a4', 'a2', '', 'action', 'Treat the cause; for induction in boys use testosterone esters IM (avoid oral methyltestosterone) or hCG plus FSH in CHH; in girls use transdermal estradiol 3–7 mcg/day, titrated about every 6 months over 24–36 months, adding a progestogen after 18–24 months or on breakthrough bleeding'],
      ['e1', 'a3', '', 'endpoint', 'Manage the underlying cause and induce puberty with specialist input; offer genetic and reproductive counselling'],
      ['e2', 'a4', '', 'endpoint', 'Monitor growth, bone age and pubertal progression; support body image and psychosocial wellbeing'],
    ]),
  ],
  '40': [
    fc('Evaluation of early (precocious) puberty', [
      ['s', null, '', 'start', 'Suspected early puberty before 8 years (girls) or 9 years (boys)'],
      ['a1', 's', '', 'assess', 'History and examination: growth pattern, Tanner stage, skin (café-au-lait), visual fields; bone age; LH, FSH, oestradiol/testosterone, DHEAS; urinalysis for exogenous hormones'],
      ['a2', 'a1', '', 'action', 'GnRH stimulation test: 100 µg after an overnight fast; measure FSH, LH, oestradiol/testosterone at 15, 30, 45 and 60 minutes'],
      ['d1', 'a2', '', 'decision', 'LH/FSH rise after GnRH stimulation?'],
      ['e1', 'd1', 'YES', 'endpoint', 'Central cause: MRI brain/pituitary if indicated; treat underlying cause and refer to specialist'],
      ['e2', 'd1', 'NO', 'endpoint', 'Peripheral cause: investigate McCune–Albright, testotoxicosis, exogenous hormones or hCG-secreting tumour; manage the cause'],
    ]),
  ],
};
