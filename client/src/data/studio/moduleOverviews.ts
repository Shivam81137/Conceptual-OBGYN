/**
 * Hand-edited module overviews for the 45 PG modules.
 *
 * These are the only text shown in the study-page overview card. They are kept
 * separate from the long search/editor summary and sourceTag fields so the
 * overview stays short without deleting clinical or source data elsewhere.
 *
 * Editorial rules: 35-60 words, at most 3 sentences, 3-5 learning areas, and a
 * compact guideline/source attribution (never a full bibliography).
 */

export interface ModuleOverview {
  readonly description: string;
  readonly learningAreas: readonly string[];
  readonly guideline: string;
}

export const MODULE_OVERVIEWS: Readonly<Record<string, ModuleOverview>> = {
  "pg-torch-infections": {
    description:
      "Understand how common congenital infections pass from mother to fetus and cause fetal or neonatal harm. This module covers serology and IgG avidity, targeted investigation and imaging, and the management of toxoplasmosis, syphilis, rubella, CMV, HSV, parvovirus B19 and VZV.",
    learningAreas: [
      "Congenital infection overview",
      "Serology and IgG avidity",
      "Fetal imaging and diagnosis",
      "Organism-specific management",
    ],
    guideline: "Chapter 20: TORCH Infections (Pavika Lal et al.)",
  },
  "pg-mod-02-fgr": {
    description:
      "Learn how to distinguish a constitutionally small fetus from pathological fetal growth restriction and why this distinction shapes care. This module covers early and late FGR, placental biomarkers, Doppler surveillance and the timing of delivery.",
    learningAreas: [
      "Constitutional SGA vs FGR",
      "Early and late FGR",
      "Placental biomarkers",
      "Doppler surveillance",
      "Delivery timing",
    ],
    guideline: "SOGC Clinical Practice Guideline No. 442",
  },
  "pg-mod-03-placenta-praevia-pas": {
    description:
      "Understand the diagnosis and care of placenta praevia, low-lying placenta and placenta accreta spectrum. This module covers modern terminology, ultrasound assessment, risk escalation after previous caesarean births, antenatal surveillance and planned delivery or surgical management.",
    learningAreas: [
      "Praevia vs low-lying placenta",
      "Placenta accreta spectrum",
      "Ultrasound diagnosis",
      "Antenatal surveillance",
      "Delivery and surgical care",
    ],
    guideline: "RCOG Green-top Guideline No. 27a",
  },
  "pg-mod-04-endometrial-uterine-cancer": {
    description:
      "Learn how endometrial cancer is diagnosed, staged and treated using modern molecular and risk-based approaches. This module covers clinical presentation, tissue diagnosis, molecular classification, surgical staging and risk-adapted adjuvant therapy, including fertility-sparing options for selected women.",
    learningAreas: [
      "Clinical presentation and diagnosis",
      "Molecular classification",
      "FIGO staging",
      "Surgical management",
      "Adjuvant therapy",
    ],
    guideline: "ESGO–ESTRO–ESP Guidelines Update 2025",
  },
  "pg-mod-05-molecular-eca-adjuvant-eh": {
    description:
      "Understand how molecular classification and clinicopathological risk guide adjuvant treatment after endometrial cancer surgery. This module also covers the diagnosis and management of endometrial hyperplasia, including fertility-sparing options and the effects of tamoxifen and hormone therapy.",
    learningAreas: [
      "Molecular risk groups",
      "Adjuvant therapy selection",
      "Endometrial hyperplasia",
      "LNG-IUS and progestogens",
      "Fertility-sparing care",
    ],
    guideline: "ESGO–ESTRO–ESP 2025 • FIGO 2023",
  },
  "pg-mod-06-cervical-precancer-cin-epigenetics": {
    description:
      "Understand how HPV infection drives cervical precancer and how histological classification guides follow-up and treatment. This module covers CIN terminology, p16 immunohistochemistry, HPV genotyping, epigenetic mechanisms, risk assessment, natural history and when ablation or excision is appropriate.",
    learningAreas: [
      "CIN grading and LAST terminology",
      "HPV E6/E7 and epigenetics",
      "p16 immunohistochemistry",
      "HPV genotyping",
      "Follow-up and treatment",
    ],
    guideline: "WHO 2026 HPV Genotyping Guideline",
  },
  "pg-mod-07-transformation-zone-colposcopy": {
    description:
      "Learn the anatomy of the cervical transformation zone and how to perform and document a diagnostic colposcopy. This module covers colposcopic technique, acetic acid and iodine findings, biopsy rules, scoring systems, transformation-zone classification and referral thresholds for suspected invasion.",
    learningAreas: [
      "Transformation-zone anatomy",
      "IFCPC colposcopy terminology",
      "Acetic acid and Lugol iodine",
      "Biopsy and scoring",
      "Suspected invasion",
    ],
    guideline: "IFCPC 2011 • ASCCP 2019/2023",
  },
  "pg-mod-08-hpv-virology-vaccination": {
    description:
      "Learn how human papillomavirus causes cervical cancer and how vaccination prevents persistent infection and disease. This module covers viral structure, E6 and E7 oncoproteins, natural history, vaccine types, dose schedules and the WHO elimination targets.",
    learningAreas: [
      "HPV structure and genome",
      "E6 and E7 oncoproteins",
      "Natural history",
      "Vaccine products and schedules",
      "Cervical cancer elimination",
    ],
    guideline: "WHO 2022 position paper • SAGE 2026",
  },
  "pg-mod-09-primary-hpv-screening-ais": {
    description:
      "Learn the principles of HPV-based cervical screening and the clinical management of abnormal screening results. Understand risk-based assessment, cervical precancer classification, glandular abnormalities and the appropriate follow-up, treatment or referral pathways used in modern cervical screening programmes.",
    learningAreas: [
      "HPV screening",
      "Genotype-based risk assessment",
      "LSIL and HSIL",
      "Glandular abnormalities and AIS",
      "Management and follow-up",
    ],
    guideline: "WHO 2021 screening • WHO 2026 genotyping",
  },
  "pg-mod-10-cin-treatment-modalities": {
    description:
      "Understand how to choose between ablative and excisional treatment for cervical intraepithelial neoplasia. This module covers ablation eligibility, cryotherapy, thermal and laser techniques, LEEP and cold-knife conization, complications, obstetric risk and the principles of post-treatment surveillance.",
    learningAreas: [
      "Ablation vs excision",
      "Ablation eligibility and techniques",
      "LEEP and conization",
      "Complications and obstetric risk",
      "Post-treatment surveillance",
    ],
    guideline: "WHO 2021/2026 CIN treatment guidance",
  },
  "pg-mod-11-symptom-relief-palliative-care": {
    description:
      "Learn how to relieve pain and other symptoms in women with advanced gynaecological cancer. This module covers palliative care assessment, the analgesic ladder, morphine use and titration, opioid adverse effects, neuropathic pain and non-pain symptom management.",
    learningAreas: [
      "Early palliative care",
      "Pain and symptom assessment",
      "Analgesic ladder and morphine",
      "Opioid adverse effects",
      "Neuropathic and non-pain care",
    ],
    guideline: "ESGO 2025 • ASCO/ESMO cancer pain guidance",
  },
  "pg-mod-12-pifu-mirna-imaging-sln": {
    description:
      "Understand modern follow-up and imaging in gynaecological cancer care. This module covers patient-initiated follow-up and safety netting, HPV microRNA biology, ultrasound and MRI assessment, adnexal mass classification, sentinel lymph-node mapping, ultrastaging and their clinical applications.",
    learningAreas: [
      "Patient-initiated follow-up",
      "HPV miRNA biology",
      "Ultrasound and MRI assessment",
      "IOTA and ADNEX models",
      "Sentinel node mapping",
    ],
    guideline: "ESGO 2025 follow-up • IETA/IOTA",
  },
  "pg-mod-13-postmenopausal-ovarian-cysts": {
    description:
      "Learn how to assess and manage ovarian cysts found after menopause. This module covers simple and complex cyst morphology, ultrasound and CA-125 interpretation, risk scoring, conservative follow-up, surgical referral and genetic risk assessment and counselling.",
    learningAreas: [
      "Simple vs complex cysts",
      "Ultrasound and CA-125",
      "Risk of malignancy index",
      "Follow-up and referral",
      "BRCA and Lynch assessment",
    ],
    guideline: "RCOG Green-top Guideline No. 34 (2025)",
  },
  "pg-mod-14-ohss-rcog-gtg5": {
    description:
      "Understand the causes, recognition and management of ovarian hyperstimulation syndrome in assisted reproduction. This module covers risk factors, severity grading, fluid and thrombosis management, admission criteria, paracentesis and prevention strategies including agonist trigger and freeze-all.",
    learningAreas: [
      "VEGF and capillary leak",
      "Early vs late OHSS",
      "Severity and red flags",
      "Outpatient and inpatient care",
      "Prevention strategies",
    ],
    guideline: "RCOG Green-top Guideline No. 5 (2026)",
  },
  "pg-mod-15-umbilical-cord-prolapse": {
    description:
      "Learn how to recognise and manage umbilical cord prolapse as an obstetric emergency. This module covers risk factors, diagnosis from fetal heart rate changes, immediate positioning and cord elevation, rapid delivery and supportive measures to protect the fetus.",
    learningAreas: [
      "Presentation and risk factors",
      "Diagnosis and fetal monitoring",
      "Immediate resuscitation",
      "Expedited birth",
      "Transfer and documentation",
    ],
    guideline: "RCOG Green-top Guideline No. 50",
  },
  "pg-mod-16-antenatal-corticosteroids": {
    description:
      "Understand how antenatal corticosteroids improve fetal lung maturation and reduce complications associated with preterm birth. This module covers treatment eligibility, appropriate drug regimens, timing, maternal safety and the important neonatal outcomes that guide clinical decisions.",
    learningAreas: [
      "Indications and eligibility",
      "Gestational-age recommendations",
      "Betamethasone and dexamethasone",
      "Maternal and neonatal effects",
      "Monitoring and repeat courses",
    ],
    guideline: "RCOG Green-top Guideline No. 74",
  },
  "pg-mod-17-prevention-early-onset-neonatal-gbs": {
    description:
      "Learn how to prevent early-onset group B streptococcal disease in newborns. This module covers maternal colonisation, risk-based screening and prophylaxis, swab collection, intrapartum antibiotic regimens, neonatal observation and the differences between RCOG and ACOG approaches.",
    learningAreas: [
      "GBS colonisation and risk",
      "Screening and swab collection",
      "Intrapartum antibiotic prophylaxis",
      "Neonatal assessment",
      "RCOG vs ACOG strategy",
    ],
    guideline: "RCOG Green-top Guideline No. 36",
  },
  "pg-mod-18-assisted-vaginal-birth-oasis": {
    description:
      "Understand how to perform assisted vaginal birth safely and recognise obstetric anal sphincter injury. This module covers station classification, prerequisites, vacuum and forceps use, stopping rules, episiotomy, perineal tear grading, repair, follow-up and future pregnancy counselling.",
    learningAreas: [
      "Classification and prerequisites",
      "Vacuum vs forceps",
      "Stopping rules and episiotomy",
      "Sultan tear grading",
      "Repair and follow-up",
    ],
    guideline: "RCOG Green-top Guidelines No. 26 and 29",
  },
  "pg-mod-19-hiv-in-pregnancy-postpartum": {
    description:
      "Learn how to reduce mother-to-child HIV transmission and care for women living with HIV through pregnancy and postpartum. This module covers antiretroviral therapy, viral-load monitoring, delivery planning, neonatal prophylaxis, infant testing and feeding decisions for mother and infant.",
    learningAreas: [
      "Prevention of transmission",
      "Antiretroviral therapy",
      "Viral-load monitoring",
      "Delivery planning",
      "Neonatal care and feeding",
    ],
    guideline: "BHIVA 2025 HIV in pregnancy guideline",
  },
  "pg-mod-20-hepatitis-b-pregnancy": {
    description:
      "Understand how to screen for hepatitis B in pregnancy and prevent transmission to the newborn. This module covers serological interpretation, maternal treatment thresholds, third-trimester tenofovir, intrapartum care, neonatal immunoprophylaxis, post-vaccination infant testing and breastfeeding guidance.",
    learningAreas: [
      "Antenatal screening and serology",
      "Maternal antiviral therapy",
      "Intrapartum management",
      "Neonatal prophylaxis",
      "Infant testing and breastfeeding",
    ],
    guideline: "SMFM Consult Series #69 (2024)",
  },
  "pg-mod-21-uterine-pathology-mesenchymal-sarcomas": {
    description:
      "Learn a practical lineage-based approach to uterine tumours and their mimics. This module covers endometrial hyperplasia and carcinoma, smooth-muscle tumour variants, leiomyosarcoma, endometrial stromal sarcoma, adenosarcoma and carcinosarcoma, with key diagnostic criteria and examiner pitfalls.",
    learningAreas: [
      "Lineage-based classification",
      "Endometrial hyperplasia and carcinoma",
      "Leiomyoma variants and LMS",
      "Endometrial stromal sarcoma",
      "Adenosarcoma and carcinosarcoma",
    ],
    guideline: "WHO-style lineage classification • FIGO grading",
  },
  "pg-mod-22-gynae-onco-complications-pkpd-modern-rt": {
    description:
      "Understand common surgical complications, drug principles and radiotherapy options in gynaecological oncology. This module covers vascular and urinary injury, lymphocele, chylous ascites, pelvic infection, ERAS care, prognostic scores, Calvert dosing and modern radiotherapy techniques in practice.",
    learningAreas: [
      "Surgical and urinary complications",
      "Lymphocele and chylous ascites",
      "ERAS and prognostic scores",
      "Pharmacokinetics and Calvert dosing",
      "Modern radiotherapy",
    ],
    guideline: "ERAS principles • Calvert dosing • modern RT platforms",
  },
  "pg-mod-23-chronic-pelvic-pain": {
    description:
      "Learn a structured, mechanism-based approach to chronic pelvic pain. This module covers pain mechanisms, gynaecological and non-gynaecological causes, history and examination, the limited role of laparoscopy, hormonal trials, neuropathic analgesia, physiotherapy and multidisciplinary care and shared goals.",
    learningAreas: [
      "Pain mechanisms",
      "Gynaecological causes",
      "Non-gynaecological causes",
      "Assessment and red flags",
      "Multimodal management",
    ],
    guideline: "RCOG Green-top Guideline No. 41",
  },
  "pg-mod-24-premenstrual-syndrome": {
    description:
      "Understand how to diagnose and manage premenstrual syndrome and premenstrual dysphoric disorder. This module covers luteal-phase symptom patterns, prospective symptom diaries, differential diagnosis, non-drug measures, SSRIs, hormonal treatments and specialist care options when symptoms remain severe.",
    learningAreas: [
      "PMS and PMDD criteria",
      "Prospective symptom diary",
      "Differential diagnosis",
      "Non-drug and SSRI treatment",
      "Hormonal and specialist care",
    ],
    guideline: "ISPMD Core PMD framework • DSM-5",
  },
  "pg-mod-25-shoulder-dystocia": {
    description:
      "Learn how to recognise and manage shoulder dystocia during vaginal birth. This module covers risk factors, the limits of prediction, call for help, manoeuvres in sequence, avoidance of fundal pressure, documentation and neonatal follow-up for the family.",
    learningAreas: [
      "Recognition and risk factors",
      "Initial response and positioning",
      "Manoeuvres and escalation",
      "Documentation",
      "Neonatal and maternal follow-up",
    ],
    guideline: "RCOG Green-top Guideline No. 42",
  },
  "pg-mod-26-ecv-breech": {
    description:
      "Understand how to counsel and manage breech presentation at term and external cephalic version. This module covers ECV timing, predictors of success, tocolysis, monitoring, anti-D administration and the choice between planned caesarean and vaginal breech birth.",
    learningAreas: [
      "Breech presentation and types",
      "ECV eligibility and timing",
      "Technique and monitoring",
      "Vaginal breech birth",
      "Caesarean and counselling",
    ],
    guideline: "RCOG Green-top Guidelines 20a and 20b",
  },
  "pg-mod-27-obesity-pregnancy": {
    description:
      "Learn how to provide respectful, risk-based care for women with obesity before and during pregnancy. This module covers preconception advice, antenatal risk assessment, thromboprophylaxis, fetal surveillance, intrapartum care, safe caesarean technique and comprehensive postpartum support.",
    learningAreas: [
      "Preconception and early care",
      "Antenatal risk assessment",
      "VTE thromboprophylaxis",
      "Fetal surveillance and birth",
      "Postpartum and bariatric care",
    ],
    guideline: "RCOG Green-top Guideline No. 72",
  },
  "pg-mod-28-pregnancy-breast-cancer": {
    description:
      "Learn how to diagnose and treat breast cancer during pregnancy and postpartum while protecting the fetus and supporting informed choices. This module covers imaging, biopsy, surgery, chemotherapy, sentinel node technique, delivery timing, breastfeeding restrictions and future pregnancy planning.",
    learningAreas: [
      "Diagnosis and imaging",
      "Surgery and sentinel node",
      "Chemotherapy in pregnancy",
      "Delivery timing",
      "Future pregnancy planning",
    ],
    guideline: "RCOG Green-top Guideline No. 12 (2025)",
  },
  "pg-mod-29-bladder-pain-syndrome": {
    description:
      "Understand how to recognise and manage bladder pain syndrome in women. This module covers diagnosis, exclusion of mimics, pain triggers, cystoscopy, pelvic floor therapy, oral and intravesical treatments, and when to refer for specialist care.",
    learningAreas: [
      "Definition and diagnosis",
      "Differential diagnosis",
      "Cystoscopy and Hunner lesions",
      "Oral and intravesical therapy",
      "Pelvic floor and referral",
    ],
    guideline: "RCOG Green-top Guideline No. 70",
  },
  "pg-mod-30-cardiovascular-disease-pregnancy-esc-2025": {
    description:
      "Understand how to assess and manage cardiovascular disease before, during and after pregnancy. This module covers risk classification, Pregnancy Heart Team care, counselling, diagnostics, delivery planning and specific conditions such as cardiomyopathy, aortopathy and pulmonary hypertension.",
    learningAreas: [
      "mWHO risk classification",
      "Pregnancy Heart Team",
      "Preconception counselling",
      "Diagnosis and imaging",
      "Condition-specific management",
    ],
    guideline: "2025 ESC Guidelines on cardiovascular disease and pregnancy",
  },
  "pg-mod-31-heart-failure-pregnancy-smfm": {
    description:
      "Learn how to recognise and manage heart failure during pregnancy and the postpartum period. This module covers risk factors, diagnosis, safe medication use, peripartum cardiomyopathy, delivery planning, postpartum monitoring and team-based specialist care across the perinatal period.",
    learningAreas: [
      "Diagnosis in pregnancy",
      "Medication safety",
      "Peripartum cardiomyopathy",
      "Delivery planning",
      "Postpartum monitoring and teamwork",
    ],
    guideline: "SMFM Consult Series #73 (2025)",
  },
  "pg-mod-32-pregnancy-heart-disease-acog-pb212": {
    description:
      "Understand how to counsel and care for women with heart disease through pregnancy and postpartum. This module covers cardiac risk assessment, diagnostic testing in pregnancy, lesion-specific counselling, anticoagulation, delivery planning, perimortem caesarean and postpartum follow-up.",
    learningAreas: [
      "Cardiac risk assessment",
      "Diagnosis in pregnancy",
      "Lesion-specific counselling",
      "Delivery and anticoagulation",
      "Postpartum follow-up",
    ],
    guideline: "ACOG Practice Bulletin No. 212",
  },
  "pg-mod-33-anemia-pregnancy-pph-figo-2025": {
    description:
      "Learn how to prevent and treat anemia in pregnancy to reduce maternal risk and postpartum haemorrhage. This module covers screening, severity grading, iron and folate supplementation, parenteral iron, transfusion, haemoglobinopathy care and infection prevention strategies.",
    learningAreas: [
      "Definition and severity",
      "Screening and diagnosis",
      "Iron and folate supplementation",
      "Transfusion and parenteral iron",
      "PPH prevention",
    ],
    guideline: "FIGO 2025 good practice recommendations",
  },
  "pg-mod-34-preconception-care-preterm-birth-figo-2025": {
    description:
      "Understand how preconception care can reduce preterm birth and improve outcomes for mother and baby. This module covers reproductive timing, obstetric history, assisted reproduction, medical and lifestyle factors, infections and evidence-based preconception interventions and counselling.",
    learningAreas: [
      "Preterm birth burden",
      "Risk factors across domains",
      "Interpregnancy interval",
      "Lifestyle and medical care",
      "Preconception interventions",
    ],
    guideline: "FIGO 2025 good practice recommendations",
  },
  "pg-mod-35-preconception-care-cpg-2026": {
    description:
      "Understand preconception care as an ongoing process rather than a single visit. This module covers age-related risks, nutrition, folic acid, weight and bariatric surgery, substance use, vaccination, infections, chronic disease and obstetric history in pregnancy planning.",
    learningAreas: [
      "Preconception care principles",
      "Nutrition and folic acid",
      "Lifestyle and substance use",
      "Infections and vaccination",
      "Medical and obstetric risk",
    ],
    guideline: "SSGO Clinical Practice Guideline 2026",
  },
  "pg-mod-36-normal-labor": {
    description:
      "Learn the physiology of normal labor and how to evaluate and support progress safely. This module covers the three Ps, cardinal movements, true versus false labor, stage and phase thresholds, fetal monitoring, third-stage care and delayed cord clamping.",
    learningAreas: [
      "Physiology and the three Ps",
      "True vs false labor",
      "Cardinal movements",
      "Stages and progress",
      "Intrapartum and third-stage care",
    ],
    guideline: "StatPearls: Normal Labor (NBK544290, 2025)",
  },
  "pg-mod-37-antenatal-fetal-health-surveillance-sogc-441": {
    description:
      "Understand how to select and apply structured antenatal fetal health surveillance. This module covers appropriate risk-based testing, fetal movement monitoring, symphysis-fundal height, non-stress tests, biophysical profiles and Doppler, communication, shared decision-making and clear clinical documentation.",
    learningAreas: [
      "Risk-based surveillance",
      "Fetal movement monitoring",
      "NST and biophysical profile",
      "Doppler and fluid assessment",
      "Communication and escalation",
    ],
    guideline: "SOGC Clinical Practice Guideline No. 441",
  },
  "pg-mod-38-antenatal-fetal-surveillance-statpearls": {
    description:
      "Learn the methods used to monitor fetal wellbeing and reduce stillbirth risk. This module covers indications for testing, kick counts, non-stress testing, contraction stress testing, biophysical profile, modified biophysical profile and umbilical artery Doppler, with their benefits and limitations.",
    learningAreas: [
      "Indications for testing",
      "Kick counts and NST",
      "Contraction stress test",
      "Biophysical profile",
      "Doppler and limitations",
    ],
    guideline: "StatPearls: Antenatal Fetal Surveillance (NBK537123)",
  },
  "pg-mod-39-normal-abnormal-puberty-endotext": {
    description:
      "Understand normal pubertal development and how to evaluate its disorders. This module covers gonadarche, adrenarche, Tanner staging, the GnRH pulse generator, premature and precocious puberty, delayed puberty, diagnostic work-up and treatment principles in girls and boys.",
    learningAreas: [
      "Normal puberty and Tanner staging",
      "Gonadarche and adrenarche",
      "Precocious puberty",
      "Delayed puberty",
      "Diagnosis and treatment",
    ],
    guideline: "Endotext: Normal and Abnormal Puberty",
  },
  "pg-mod-40-physiology-of-puberty-statpearls": {
    description:
      "Learn the hormonal and physical changes that drive puberty in girls and boys. This module covers GnRH pulsatility, gonadotropins, sex steroids, the growth spurt, adrenarche, pubertal sequences, clinical assessment and common disorders of pubertal timing.",
    learningAreas: [
      "GnRH pulse generator",
      "Hormonal changes",
      "Female and male sequences",
      "Growth and adrenarche",
      "Pubertal disorders",
    ],
    guideline: "StatPearls: Physiology of Puberty (NBK534827)",
  },
  "pg-mod-41-urinary-incontinence-pelvic-organ-prolapse-nice-ng123": {
    description:
      "Learn how to assess and manage urinary incontinence and pelvic organ prolapse as one pelvic floor problem. This module covers stress, urgency and mixed leakage, POP-Q staging, conservative training, pessaries, medicines, surgery choices and mesh safeguards.",
    learningAreas: [
      "Stress, urgency and mixed incontinence",
      "POP-Q compartment assessment",
      "Training, pessary and medicines",
      "Incontinence and prolapse surgery",
      "Mesh complications and follow-up",
    ],
    guideline: "NICE Guideline NG123 (2019)",
  },
  "pg-mod-42-urinary-incontinence-eau-pocket-guidelines-2020": {
    description: "EAU urinary incontinence guidance converts leakage classification into a strength-rated stepped pathway, from standardised assessment and conservative therapy to matched drugs and counselled invasive treatment. It is especially useful for do-not-do testing rules and mixed incontinence decisions.",
    learningAreas: ["Classification and assessment", "Conservative and drug therapy", "Invasive urgency treatment", "Stress incontinence surgery", "Follow-up and referral"],
    guideline: "EAU Pocket Guidelines on Urinary Incontinence 2020",
  },
  "pg-mod-43-uncomplicated-stress-ui-acog-committee-opinion-603": {
    description: "Learn to separate uncomplicated from complicated stress urinary incontinence before primary sling surgery. Master the six-step basic evaluation, key thresholds, and when selective urodynamics or referral is needed instead of routine testing for every woman before surgery.",
    learningAreas: ["Six-step basic evaluation", "Uncomplicated versus complicated criteria", "Cough stress test technique", "Urodynamics evidence and referral"],
    guideline: "ACOG Committee Opinion 603, joint with AUGS (2014)",
  },
  "pg-mod-44-mtp-amendment-act-2021-comprehensive-abortion-care-india": {
    description: "Indian abortion law widened in 2021, yet unsafe abortion persists where awareness, providers, affordability and contraception lag. This module links the gestational legal pathway to comprehensive abortion care, confidentiality, referral, counselling and postabortion family planning for PG revision.",
    learningAreas: ["Legal timeline and 2021 thresholds", "Comprehensive abortion care and safety categories", "Unsafe-abortion burden and barriers", "Eligibility, Medical Board and confidentiality", "Counselling and postabortion contraception"],
    guideline: "Kumari & Kishore, IJCM 2021; MTP Amendment Act and Rules 2021",
  },
  "pg-mod-45-female-sui-surgery-minimum-data-set-sufu-augs-ics-2024": {
    description: "A research-methods module on the 2024 SUFU, AUGS and ICS minimum data set for female SUI surgery. It converts 33 standards across 4 areas into a practical checklist for appraising papers, counselling with comparable evidence and designing credible studies.",
    learningAreas: ["Why SUI literature was incomparable", "42 items and 33 standards", "Appraising a surgical paper", "Designing a minimum-data-set study"],
    guideline: "SUFU/AUGS/ICS 2024 minimum data set",
  },
};

export function overviewForModule(moduleId: string): ModuleOverview | undefined {
  return MODULE_OVERVIEWS[moduleId];
}
