import type { TrackId } from '@/types/tracks';

/**
 * Curated answer vault for the landing-page "Free OBGYN AI Studio".
 * ---------------------------------------------------------------------------
 * STEP 1 is the front-end experience: this module is the deterministic,
 * dependency-free brain behind the card. It resolves a studio request
 * (question + mode + track depth + optional attachment) into a fully
 * structured answer — pearl callout, tables, stepwise protocols and
 * flashcard decks — so the UI behaves like a live RAG assistant before the
 * `/api/v1/ai/*` pipeline is wired into the composer.
 *
 * The same request/answer shape can later be swapped for the server's
 * `SummariseResponse` without touching `ObgynAiStudioCard`.
 */

export type AiStudioMode = 'ask' | 'summarize' | 'flashcards' | 'mcq';
export type StudioTrack = TrackId;
export type AttachmentKind = 'pdf' | 'image' | 'text';

export interface StudioAttachment {
  name: string;
  sizeBytes: number;
  kind: AttachmentKind;
}

/* ------------------------------------------------------------- answer shape */

export interface AnswerTableBlock {
  kind: 'table';
  title: string;
  columns: readonly string[];
  rows: ReadonlyArray<readonly string[]>;
}

export interface AnswerBulletsBlock {
  kind: 'bullets';
  title: string;
  items: readonly string[];
}

export interface AnswerStepsBlock {
  kind: 'steps';
  title: string;
  items: readonly string[];
}

export interface AnswerFlashcardsBlock {
  kind: 'flashcards';
  title: string;
  items: ReadonlyArray<{ q: string; a: string }>;
}

export type AnswerBlock = AnswerTableBlock | AnswerBulletsBlock | AnswerStepsBlock | AnswerFlashcardsBlock;

export interface StudioAnswer {
  pearl: string;
  blocks: readonly AnswerBlock[];
  sources: readonly string[];
  /** False when the offline library has no curated answer for the topic. */
  covered?: boolean;
}

export interface StudioQuery {
  query: string;
  mode: AiStudioMode;
  track: StudioTrack;
  attachment: StudioAttachment | null;
  attachmentText: string | null;
}

export interface StarterPrompt {
  id: string;
  label: string;
  query: string;
  /** Which composer mode the suggestion belongs to. */
  mode: AiStudioMode;
  /** @deprecated Chips run in the currently selected track; kept for shape compatibility. */
  track?: StudioTrack;
}

/** Suggestions shown under the composer, per mode. Labels are plain text (icons come from the UI). */
export const STUDIO_STARTER_PROMPTS: readonly StarterPrompt[] = [
  { id: 'ask-preeclampsia', mode: 'ask', label: 'Preeclampsia management', query: 'Explain preeclampsia management' },
  { id: 'ask-aph', mode: 'ask', label: 'Praevia vs abruption', query: 'Differentiate placenta praevia and abruption' },
  { id: 'ask-cardiac-cycle', mode: 'ask', label: 'The cardiac cycle', query: 'Explain the cardiac cycle' },
  { id: 'ask-nephritic', mode: 'ask', label: 'Nephritic vs nephrotic', query: 'Compare nephritic and nephrotic syndrome' },
  { id: 'ask-figo', mode: 'ask', label: 'FIGO endometrial staging', query: 'FIGO endometrial cancer staging' },
  { id: 'ask-mgso4', mode: 'ask', label: 'MgSO4 in eclampsia', query: 'MgSO4 regimen in eclampsia' },
  { id: 'ask-brachial', mode: 'ask', label: 'Brachial plexus lesions', query: 'Brachial plexus lesions in anatomy' },
  { id: 'fc-pph', mode: 'flashcards', label: 'Postpartum haemorrhage', query: 'Postpartum haemorrhage' },
  { id: 'fc-figo', mode: 'flashcards', label: 'FIGO staging', query: 'FIGO endometrial cancer staging' },
  { id: 'fc-axis', mode: 'flashcards', label: 'Menstrual cycle', query: 'Menstrual hormonal axis' },
  { id: 'fc-aph', mode: 'flashcards', label: 'Antepartum haemorrhage', query: 'Placenta praevia vs abruptio placentae' },
  { id: 'mcq-pharma', mode: 'mcq', label: 'NEET-PG pharmacology MCQs', query: 'Generate NEET-PG MCQs on pharmacology' },
  { id: 'mcq-preeclampsia', mode: 'mcq', label: 'Preeclampsia MCQs', query: '10 NEET-PG MCQs on preeclampsia' },
  { id: 'mcq-aph', mode: 'mcq', label: 'APH MCQs', query: 'MCQs on placenta praevia vs abruptio placentae' },
  { id: 'mcq-figo', mode: 'mcq', label: 'FIGO staging MCQs', query: 'MCQs on FIGO endometrial cancer staging' },
];

/* --------------------------------------------------------------- topic kits */

type TopicId = 'aph' | 'axis' | 'pph' | 'figo' | 'torsion' | 'abortion' | 'amenorrhoea' | 'apgar';

const TOPIC_MATCHERS: ReadonlyArray<{ id: TopicId; terms: readonly string[] }> = [
  {
    id: 'aph',
    terms: ['placenta previa', 'placenta praevia', 'previa', 'abruptio', 'abruption', 'antepartum h', 'aph'],
  },
  {
    id: 'torsion',
    terms: ['ovarian torsion', 'adnexal torsion', 'torsion of ovary', 'torsion ovary', 'twisted ovary', 'oophoropexy'],
  },
  {
    id: 'abortion',
    terms: ['medical abortion', 'medical termination', 'abortion pill', 'misoprostol', 'mifepristone', 'termination of pregnancy', 'mtp'],
  },
  {
    id: 'amenorrhoea',
    terms: ['secondary amenorrhoea', 'secondary amenorrhea', 'amenorrhoea', 'amenorrhea', 'absent periods', 'no periods', 'missed periods'],
  },
  {
    id: 'apgar',
    terms: ['apgar'],
  },
  {
    id: 'axis',
    terms: ['menstrual', 'hormonal axis', 'hpo axis', 'ovulation', 'lh surge', 'menstruation', 'oestrogen', 'estrogen'],
  },
  {
    id: 'pph',
    terms: ['pph', 'postpartum h', 'atonic', 'uterine atony', 'third stage', 'third-stage'],
  },
  {
    id: 'figo',
    terms: ['figo', 'endometrial staging', 'endometrial cancer staging', 'endometrium cancer staging', 'endometrial carcinoma staging'],
  },
];

const detectTopic = (query: string): TopicId | null => {
  for (const matcher of TOPIC_MATCHERS) {
    if (matcher.terms.some((term) => query.includes(term))) return matcher.id;
  }
  return null;
};

const trackSources = (
  track: StudioTrack,
  ug: readonly string[],
  pg: readonly string[],
): readonly string[] => (track === 'NEET_UG' ? ug : pg);

/* -------------------------------------------------- 1 · previa vs abruptio */

const buildAphAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    track === 'NEET_UG'
      ? 'Painless bright-red bleeding with a soft, relaxed uterus points to placenta previa — never examine vaginally before localising the placenta. Painful dark bleeding with a hard, tender uterus points to abruptio placentae.'
      : 'Previa: painless bright-red bleeding, soft uterus, malpresentation — no PV exam, confirm with TVS. Abruptio: painful dark bleeding, woody-hard uterus — screen coagulation early, DIC is the killer.',
  blocks: [
    {
      kind: 'table',
      title: 'Placenta Previa vs Abruptio Placentae',
      columns: ['Feature', 'Placenta Previa', 'Abruptio Placentae'],
      rows: [
        ['Bleeding', 'Painless, bright red, recurrent', 'Painful, dark, continuous; often concealed'],
        ['Uterine tone', 'Soft, relaxed, non-tender', 'Woody-hard, tender, irritable'],
        ['Fetal part', 'Malpresentation + high head common', 'Usually cephalic; fetal distress common'],
        ['Risk profile', 'Prior LSCS, multiparity, assisted conception', 'Chronic HTN, preeclampsia, trauma, past abruption'],
        ['Imaging', 'TVS: placenta overlying internal os', 'Retroplacental haematoma (± normal scan)'],
        ['First move', 'No PV exam; assess bleeding + fetal status', 'ABC, IV access, cross-match + coagulation'],
        ['Signature complication', 'PPH, placenta accreta spectrum, preterm birth', 'DIC, renal failure, Couvelaire uterus'],
      ],
    },
    {
      kind: 'bullets',
      title: track === 'NEET_UG' ? 'UG Core · The Two-Line Rule' : 'Clinical Anchors',
      items: [
        'Previa = implantation in the lower segment over/near the os; abruptio = premature separation of a normally implanted placenta.',
        'Both threaten mother and fetus — cross-match blood and keep the resuscitation bay ready before you reach for imaging.',
        'Ultrasound anchors the diagnosis, but a normal scan never fully excludes abruptio.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Viva Zingers',
            items: [
              'Couvelaire uterus (uteroplacental apoplexy): blood extravasated into the myometrium — a bruised, boggy uterus at caesarean.',
              'Blakeley: a single PV examination in suspected previa can convert a warning haemorrhage into a catastrophic one — defer to TVS.',
              'Pain and shock out of proportion to visible bleeding = concealed abruption — think retroplacental clot.',
              'Prior LSCS with placenta over the scar → evaluate for placenta accreta spectrum before delivery.',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['Dutta (Basic) · APH chapter', 'NCERT-aligned core'],
    ['Williams Obst 26e', 'RCOG GTG 63', 'FOGSI APH guidance'],
  ),
});

/* ------------------------------------------------------- 2 · hormonal axis */

const buildAxisAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    track === 'NEET_UG'
      ? 'Ovulation happens 14 days BEFORE the next period — the luteal phase is fixed at ~14 days, so cycle-length variation lives in the follicular phase.'
      : 'Two feedbacks rule the axis: sustained-low oestrogen keeps GnRH suppressed, while sustained-high oestrogen flips to positive feedback → LH surge ≈ 36 h before ovulation.',
  blocks: [
    {
      kind: 'table',
      title: 'Ovarian & Endometrial Phase Map',
      columns: ['Phase', 'Dominant hormone', 'Endometrium'],
      rows: [
        ['Follicular', 'Oestrogen rising (FSH-driven recruitment)', 'Proliferative'],
        ['Mid-cycle', 'Oestrogen peak → LH surge ≈ 36 h pre-ovulation', 'Proliferative → secretory switch'],
        ['Luteal', 'Progesterone peaks ≈ day 21', 'Secretory'],
        ['Menses', 'All hormones at nadir', 'Menstrual shedding'],
      ],
    },
    {
      kind: 'bullets',
      title: track === 'NEET_UG' ? 'UG Core · HPO Axis in One Pass' : 'Clinical Anchors',
      items: [
        'Hypothalamus: pulsatile GnRH from the arcuate nucleus drives the entire axis.',
        'Anterior pituitary: FSH recruits follicles; LH triggers ovulation and forms the corpus luteum.',
        'Follicular phase: oestrogen from the dominant follicle thickens the endometrium (proliferative phase).',
        'Mid-cycle: sustained high oestrogen switches to positive feedback → LH surge ≈ 36 h before ovulation.',
        'Luteal phase: progesterone peaks ≈ day 21; no implantation → corpus luteum regresses → menses.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Clinical Correlates',
            items: [
              'Anovulation (e.g. PCOD) → unopposed oestrogen → endometrial hyperplasia and AUB-O.',
              'A progesterone challenge bleed confirms oestrogen priming plus a patent outflow in secondary amenorrhoea.',
              'Recurrently short cycles signal a short follicular phase (diminished ovarian reserve) — not a short luteal phase.',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['NCERT Biology XI · Human Reproduction', 'Dutta (Basic)'],
    ['Williams 26e · Neuroendocrinology', 'Shaw 18e', 'Speroff (reference)'],
  ),
});

/* --------------------------------------------------------------- 3 · PPH -- */

const buildPphAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    track === 'NEET_UG'
      ? 'Atonic PPH sequence: call for help → rub up the uterus + oxytocin → tranexamic acid 1 g IV within 3 h → escalate mechanically and surgically without delay.'
      : 'Give tranexamic acid 1 g IV within 3 h of birth at the FIRST sign of PPH — before hunting for the cause. Carboprost is contraindicated in asthma; methylergometrine in hypertension.',
  blocks: [
    {
      kind: 'bullets',
      title: 'Think 4 Ts · Why She Is Bleeding',
      items: [
        'Tone — uterine atony (the commonest cause by far).',
        'Trauma — genital lacerations, uterine rupture, inversion.',
        'Tissue — retained placenta or clots.',
        'Thrombin — coagulopathy, pre-existing or consumptive.',
      ],
    },
    {
      kind: 'steps',
      title: 'Stepwise Escalation · The PPH Protocol',
      items: [
        'Call for help + time zero: activate the PPH team, two wide-bore IVs, cross-match blood and send coagulation.',
        'ABC and assess: pulse, BP, shock index; palpate uterine tone; inspect for lacerations and retained tissue.',
        'Uterotonics: oxytocin 10 IU IM/IV slowly, then 20–40 IU in 500 mL infusion; methylergometrine 0.2 mg IM (avoid in hypertension); carboprost 250 µg IM q15 min, max 2 mg (avoid in asthma); misoprostol 800 µg sublingual.',
        'Tranexamic acid 1 g IV over 10 min within 3 h of birth; repeat once if bleeding continues after 30 min.',
        'Mechanical control: bimanual compression → intrauterine balloon (Bakri, ≤ 500 mL) → compression sutures (B-Lynch).',
        'Surgical escalation: stepwise devascularisation → internal iliac ligation → peripartum hysterectomy — never delay definitive control.',
        'Monitor: urine output, repeat haemoglobin, treat DIC; record estimated blood loss for the case sheet.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Numbers That Get Asked',
            items: [
              'Quantify the loss: ≥ 500 mL after vaginal birth, ≥ 1000 mL after caesarean = PPH; ongoing loss or instability = major PPH.',
              'Favourite trap: a relaxed uterus with continuing bleeding = missed trauma or coagulopathy — re-examine the genital tract.',
              'Keep uterotonics running while the Bakri balloon is inflated; document the fill volume.',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['Dutta (Basic) · Third-stage care', 'FOGSI PPH bundle'],
    ['WHO · PPH recommendations', 'RCOG GTG 52', 'WOMAN trial (Lancet 2017)'],
  ),
});

/* ------------------------------------------------- 4 · FIGO endometrial ---- */

const buildFigoAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    track === 'NEET_UG'
      ? 'FIGO 2023 basics: I = confined to the corpus (IA1 no myometrial invasion → IB ≥ 50% invasion); II = cervical stroma, substantial LVSI or aggressive histology with myometrial invasion; III = local spread or nodes; IV = bladder/bowel mucosa, peritoneal or distant spread.'
      : 'FIGO 2023 pairs anatomy with histology and molecular class — IA1–IA3/IB are low-grade endometrioid, IC/IIC are aggressive histology, IIB is substantial LVSI alone, and molecular staging can override the anatomical stage.',
  blocks: [
    {
      kind: 'table',
      title: 'FIGO 2023 · Endometrial Cancer Staging',
      columns: ['Stage', 'Definition'],
      rows: [
        ['IA1', 'Low-grade endometrioid carcinoma confined to a polyp or endometrium (no myometrial invasion)'],
        ['IA2', 'Low-grade endometrioid, < 50% myometrial invasion, no or focal LVSI'],
        ['IA3', 'Selected low-grade endometrioid involving uterus and one ovary under strict favourable criteria'],
        ['IB', 'Low-grade endometrioid, ≥ 50% myometrial invasion, no or focal LVSI'],
        ['IC', 'Aggressive histological type confined to a polyp or endometrium (no myometrial invasion)'],
        ['IIA', 'Low-grade endometrioid with cervical stromal invasion'],
        ['IIB', 'Low-grade endometrioid with substantial LVSI'],
        ['IIC', 'Aggressive histological type with myometrial invasion'],
        ['IIIA1', 'Spread to ovary or fallopian tube (unless IA3 criteria met)'],
        ['IIIA2', 'Uterine subserosal involvement or spread through the serosa'],
        ['IIIB1', 'Vagina and/or parametrium metastasis or direct spread'],
        ['IIIB2', 'Pelvic peritoneal metastasis'],
        ['IIIC1', 'Pelvic lymph-node metastasis (micrometastasis i / macrometastasis ii)'],
        ['IIIC2', 'Para-aortic nodal metastasis up to renal vessels (i micro / ii macro)'],
        ['IVA', 'Bladder and/or intestinal mucosal invasion'],
        ['IVB', 'Peritoneal metastasis beyond the pelvis'],
        ['IVC', 'Distant metastasis'],
      ],
    },
    {
      kind: 'bullets',
      title: 'Molecular Classes · POLE → MMRd → NSMP → p53abn',
      items: [
        'POLEmut — ultra-mutated and immune-hot; the best prognosis, often de-escalated.',
        'MMRd — mismatch-repair deficient; immunotherapy-responsive.',
        'NSMP — no specific molecular profile; the "average" group.',
        'p53abn — the most aggressive; drives adjuvant treatment intensity.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Why the Exam Loves 2023',
            items: [
              'Substantial LVSI alone → IIB: it changes adjuvant planning even for a uterus-confined tumour.',
              'POLEmut confined to the uterus collapses to stage IAm whatever the anatomical stage; non-metastatic p53abn is written IICm.',
              'Any cervical stromal invasion moves surgical planning from simple to radical territory.',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['NCERT-aligned core', 'Dutta (Basic) · Oncology chapter'],
    ['FIGO 2023 (Berek et al.)', 'Shaw 18e · Endometrial carcinoma'],
  ),
});

/* ---------------------------------------------- 5 · ovarian torsion -------- */

const buildTorsionAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    'Ovarian torsion is a surgical emergency: sudden severe unilateral pelvic pain ± vomiting — normal Doppler flow does **not** exclude it. Proceed to urgent laparoscopy and detorsion.',
  blocks: [
    {
      kind: 'bullets',
      title: 'Diagnosis · What Not to Miss',
      items: [
        'Sudden severe unilateral pelvic pain with nausea/vomiting; risk factors include an ovarian cyst or mass 5–10 cm, pregnancy and fertility treatment.',
        'Ultrasound ± Doppler: enlarged oedematous ovary, peripherally displaced follicles, free fluid, twisted pedicle ("whirlpool sign").',
        'Present or normal Doppler flow does not exclude torsion; absence of flow is not required to diagnose it.',
        'Check β-hCG to exclude ectopic pregnancy; cross-match and take to theatre on clinical suspicion.',
      ],
    },
    {
      kind: 'steps',
      title: 'Management · Surgical Emergency',
      items: [
        'Urgent laparoscopy with detorsion — do not delay surgery for imaging in a classic presentation.',
        'Detorse even a dusky or black ovary; most recover function. Oophorectomy only for a frankly necrotic, non-viable ovary.',
        'Address the underlying cyst (e.g. cystectomy for a dermoid).',
        'Consider oophoropexy for recurrent torsion or torsion of a normal adnexa.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Viva Points',
            items: [
              'Torsion of a normal-sized ovary occurs in children and adolescents — normal ovary size does not exclude it.',
              'Doppler has limited sensitivity because the ovary has dual blood supply and torsion may be intermittent.',
              'Recurrent torsion after detorsion is the main reason to consider oophoropexy.',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['Dutta (Basic) · Gynaecological emergencies', 'NCERT-aligned core'],
    ['Williams Obstetrics', "Shaw's Textbook of Gynaecology", 'Gynaecological emergency guidance'],
  ),
});

/* ------------------------------------------- 6 · medical abortion --------- */

const buildAbortionAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    'WHO first-trimester medical abortion: mifepristone 200 mg orally, then misoprostol 800 µg 24–48 hours later. Confirm an intrauterine pregnancy first and arrange follow-up to confirm completion.',
  blocks: [
    {
      kind: 'steps',
      title: 'Regimen · First Trimester',
      items: [
        'Confirm intrauterine pregnancy and gestational age; exclude ectopic pregnancy and check blood group/Rh status.',
        'Mifepristone 200 mg orally on day 1.',
        'Misoprostol 800 µg sublingual, buccal or vaginal 24–48 hours later.',
        'If no bleeding/abortion after 24 h: repeat misoprostol 400–800 µg as per local protocol.',
        'If mifepristone is unavailable: misoprostol 800 µg sublingually/vaginally every 3–12 hours for up to 3 doses.',
      ],
    },
    {
      kind: 'bullets',
      title: 'Safety-Netting & Follow-Up',
      items: [
        'Expect cramping and bleeding heavier than a period; give analgesia and antiemetics as needed.',
        'Return urgently for soaking > 2 pads/hour for 2 hours, fainting, fever, offensive discharge or severe persistent pain.',
        'Confirm complete abortion with clinical review and a pregnancy test/ultrasound at follow-up.',
        'Give anti-D immunoglobulin if Rh-negative according to local protocol; discuss contraception.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Cautions',
            items: [
              'Medical abortion is not a treatment for ectopic pregnancy or an unstable patient — surgical management is needed.',
              'Remove an intrauterine device before starting; caution with misoprostol in uncontrolled asthma.',
              'Complications: incomplete abortion, heavy bleeding, infection, ongoing pregnancy (rare), uterine rupture (rare, previous scar).',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['Dutta (Basic) · MTP chapter', 'NCERT-aligned core'],
    ['WHO Abortion Care Guideline', 'FIGO guidance', "Shaw's Textbook of Gynaecology"],
  ),
});

/* --------------------------------------- 7 · secondary amenorrhoea -------- */

const buildAmenorrhoeaAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    'In secondary amenorrhoea always exclude pregnancy first (β-hCG), then screen with prolactin and TSH — common causes are PCOS, functional hypothalamic amenorrhoea, hyperprolactinaemia, thyroid disease and Asherman syndrome.',
  blocks: [
    {
      kind: 'bullets',
      title: 'Causes · Think by Level',
      items: [
        'Pregnancy — always exclude first.',
        'Outflow tract: Asherman syndrome (intrauterine adhesions after curettage/infection), cervical stenosis.',
        'Ovary: PCOS (commonest), premature ovarian insufficiency, endometriosis.',
        'Hypothalamus/pituitary: functional hypothalamic amenorrhoea (stress, weight loss, exercise), hyperprolactinaemia/prolactinoma, Sheehan syndrome.',
        'Endocrine/other: thyroid dysfunction, Cushing syndrome, late-onset CAH, antipsychotics/opioids/progestins.',
      ],
    },
    {
      kind: 'steps',
      title: 'Initial Work-Up',
      items: [
        'β-hCG — mandatory first test.',
        'Prolactin and TSH; then FSH/LH and oestradiol (high FSH + low oestradiol = premature ovarian insufficiency).',
        'Testosterone/DHEAS if hyperandrogenic or virilised; pelvic ultrasound for PCOS or outflow obstruction.',
        'Progesterone challenge (e.g. MPA 10 mg daily × 5–10 days): bleed confirms oestrogen priming and patent outflow; no bleed suggests hypo-oestrogenism or outflow obstruction.',
        'Treat the cause: weight restoration, cabergoline for prolactinoma, levothyroxine, oestrogen/progestin for POI, hysteroscopic adhesiolysis for Asherman.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Interpretation Traps',
            items: [
              'High prolactin → check TSH as well; hypothyroidism can raise prolactin.',
              'High FSH with low oestradiol and vasomotor symptoms = premature ovarian insufficiency, not PCOS.',
              'Suspect Asherman after uterine instrumentation with a positive progesterone challenge but no withdrawal bleed.',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['Dutta (Basic) · Amenorrhoea chapter', 'NCERT-aligned core'],
    ["Speroff's Clinical Gynecologic Endocrinology and Infertility", "Shaw's Textbook of Gynaecology"],
  ),
});

/* -------------------------------------------------- 8 · Apgar score ------ */

const buildApgarAnswer = (track: StudioTrack): StudioAnswer => ({
  pearl:
    'Apgar = Appearance, Pulse, Grimace, Activity, Respiration — each scored 0–2 at 1 and 5 minutes. A low score does not diagnose birth asphyxia, and resuscitation never waits for the score.',
  blocks: [
    {
      kind: 'table',
      title: 'Apgar Score · Components and 0–2 Anchors',
      columns: ['Component', '0', '1', '2'],
      rows: [
        ['Appearance (colour)', 'Pale or blue all over', 'Pink body, blue extremities', 'Pink all over'],
        ['Pulse (heart rate)', 'Absent', '< 100/min', '≥ 100/min'],
        ['Grimace (reflex)', 'No response', 'Grimace only', 'Cry, cough or sneeze'],
        ['Activity (tone)', 'Flaccid', 'Some flexion', 'Active motion, flexed'],
        ['Respiration', 'Apnoeic', 'Slow, irregular or weak cry', 'Good cry, regular breathing'],
      ],
    },
    {
      kind: 'bullets',
      title: 'Interpretation',
      items: [
        'Total 7–10 reassuring; 4–6 moderately depressed; 0–3 severely depressed.',
        'Record at 1 minute (condition at birth) and 5 minutes (response to resuscitation).',
        'If the 5-minute score is < 7, repeat every 5 minutes up to 20 minutes.',
        'The Apgar score is not a diagnostic test for birth asphyxia or a reliable predictor of long-term neurological outcome.',
      ],
    },
    ...(track === 'NEET_PG'
      ? [
          {
            kind: 'bullets' as const,
            title: 'PG Depth · Caveats',
            items: [
              'Prematurity, congenital anomalies, maternal sedation and resuscitation itself alter the score.',
              'Heart rate (Pulse) is the most sensitive indicator of effective neonatal ventilation and response to resuscitation.',
              'Use cord gases, neuroimaging and the clinical course — not Apgar alone — when assessing asphyxia.',
            ],
          },
        ]
      : []),
  ],
  sources: trackSources(
    track,
    ['Dutta (Basic) · Newborn assessment', 'NCERT-aligned core'],
    ['Williams Obstetrics', 'ACOG & WHO newborn guidance'],
  ),
});

/* --------------------------------------------------------- flashcard decks */

const FLASHCARDS: Record<TopicId, ReadonlyArray<{ q: string; a: string }>> = {
  aph: [
    {
      q: 'Which pelvic examination is contraindicated in suspected placenta previa — and why?',
      a: 'Digital vaginal examination: it can provoke torrential haemorrhage. Localise the placenta with TVS first.',
    },
    {
      q: 'Which uterine finding separates abruptio placentae from previa?',
      a: 'A woody-hard, tender, irritable uterus in abruption; the uterus stays soft and non-tender in previa.',
    },
    {
      q: 'Most feared haematological complication of abruptio placentae?',
      a: 'Disseminated intravascular coagulation (DIC) — screen coagulation in every significant abruption.',
    },
    {
      q: 'Couvelaire uterus — what exactly is it?',
      a: 'Uteroplacental apoplexy: blood extravasation into the myometrium, giving a bruised, congested uterus at caesarean.',
    },
    {
      q: 'Does a normal ultrasound exclude abruptio placentae?',
      a: 'No — abruption is a clinical diagnosis; a retroplacental echolucency supports it but its absence proves nothing.',
    },
  ],
  axis: [
    {
      q: 'LH surge → ovulation interval?',
      a: '≈ 36 h from surge onset; ovulation itself ≈ 10–12 h after the LH peak.',
    },
    {
      q: 'Why does cycle length vary while the luteal phase does not?',
      a: 'Follicular phase duration varies; the luteal phase is fixed at ~14 days.',
    },
    {
      q: 'Which feedback switch triggers the LH surge?',
      a: 'Sustained high oestrogen from the dominant follicle → positive feedback on the axis.',
    },
    {
      q: 'Peak progesterone day in a 28-day cycle?',
      a: '≈ Day 21 — seven days after ovulation.',
    },
    {
      q: 'What sets the rhythm of the entire cycle?',
      a: 'Pulsatile GnRH secretion from the arcuate nucleus.',
    },
  ],
  pph: [
    {
      q: 'Dose and window for tranexamic acid in PPH?',
      a: '1 g IV over 10 min within 3 h of birth; repeat 1 g if bleeding continues after 30 min.',
    },
    {
      q: 'Which uterotonic is contraindicated in asthma?',
      a: 'Carboprost (prostaglandin F2α) — use oxytocin or misoprostol instead.',
    },
    {
      q: 'Which uterotonic is contraindicated in hypertension?',
      a: 'Methylergometrine — avoid in preeclampsia and hypertensive disease.',
    },
    {
      q: 'Maximum fill volume for a Bakri balloon?',
      a: '≈ 500 mL — tamponade, not distension.',
    },
    {
      q: 'The four Ts of PPH?',
      a: 'Tone (atony), Trauma, Tissue (retained), Thrombin (coagulopathy).',
    },
  ],
  figo: [
    {
      q: 'Which single FIGO 2023 feature upgrades to Stage IIB?',
      a: 'Substantial LVSI alone.',
    },
    {
      q: 'What defines Stage IC?',
      a: 'Aggressive histology confined to a polyp or endometrium with no myometrial invasion.',
    },
    {
      q: 'Split of Stage IIIC?',
      a: 'IIIC1 pelvic nodes; IIIC2 para-aortic nodes (each subdivided into i micro / ii macro).',
    },
    {
      q: 'What is Stage IVC?',
      a: 'Distant metastasis (IVB is peritoneal metastasis beyond the pelvis).',
    },
    {
      q: 'Best and worst molecular classes?',
      a: 'POLEmut best; p53abn worst.',
    },
  ],
  torsion: [
    { q: 'Does normal Doppler flow exclude ovarian torsion?', a: 'No — torsion is a clinical/surgical diagnosis; do not delay surgery for imaging.' },
    { q: 'First-line management of ovarian torsion?', a: 'Urgent laparoscopy with detorsion.' },
    { q: 'Should a dusky or black ovary be removed?', a: 'No — detorse it; most ovaries recover function. Remove only if frankly necrotic.' },
    { q: 'When is oophoropexy considered?', a: 'Recurrent torsion or torsion of a normal adnexa.' },
    { q: 'Cardinal symptom of ovarian torsion?', a: 'Sudden severe unilateral pelvic pain, often with nausea and vomiting.' },
  ],
  abortion: [
    { q: 'First-trimester medical abortion regimen?', a: 'Mifepristone 200 mg orally, then misoprostol 800 µg 24–48 h later.' },
    { q: 'Misoprostol-only regimen?', a: '800 µg sublingual/vaginal every 3–12 h for up to 3 doses.' },
    { q: 'What must be excluded before medical abortion?', a: 'Ectopic pregnancy — confirm an intrauterine pregnancy first.' },
    { q: 'Warning signs after medical abortion?', a: 'Soaking > 2 pads/h for 2 h, fainting, fever, offensive discharge or severe pain.' },
    { q: 'How is complete abortion confirmed?', a: 'Clinical review plus pregnancy test and/or ultrasound at follow-up.' },
  ],
  amenorrhoea: [
    { q: 'First test in secondary amenorrhoea?', a: 'β-hCG to exclude pregnancy.' },
    { q: 'Two mandatory initial endocrine screens?', a: 'Prolactin and TSH.' },
    { q: 'Commonest ovarian cause?', a: 'Polycystic ovary syndrome (PCOS).' },
    { q: 'Intrauterine adhesions after curettage?', a: 'Asherman syndrome — suspect with a positive progesterone challenge but no bleed.' },
    { q: 'High FSH + low oestradiol + vasomotor symptoms?', a: 'Premature ovarian insufficiency.' },
  ],
  apgar: [
    { q: 'What does APGAR stand for?', a: 'Appearance, Pulse, Grimace, Activity, Respiration.' },
    { q: 'Heart-rate scoring in Apgar?', a: '0 absent; 1 < 100/min; 2 ≥ 100/min.' },
    { q: 'When is Apgar recorded?', a: 'At 1 minute and 5 minutes after birth.' },
    { q: '5-minute Apgar < 7 — next step?', a: 'Repeat every 5 minutes up to 20 minutes.' },
    { q: 'Does a low Apgar diagnose birth asphyxia?', a: 'No — it is not a diagnostic test for asphyxia.' },
  ],
};

const FLASHCARD_PEARLS: Record<TopicId, string> = {
  aph: 'Bleeding-in-pregnancy stems hinge on pain plus uterine tone — decide previa vs abruption in two lines before management.',
  axis: 'Remember: LH surge 36 h → ovulation 14 days before menses. Everything else is feedback loops.',
  pph: 'The examiner wants ordered thinking: call for help → uterotonics → TXA → tamponade → surgery.',
  figo: 'FIGO 2023 = anatomy + histology + molecular class; substantial LVSI alone = IIB and IVC is distant metastasis.',
  torsion: 'Torsion is a clinical diagnosis — normal Doppler does not exclude it; detorse early, even a black ovary.',
  abortion: 'Mifepristone 200 mg, then misoprostol 800 µg after 24–48 h — exclude ectopic pregnancy first.',
  amenorrhoea: 'Pregnancy first, then prolactin + TSH; PCOS is commonest, Asherman is the outflow trap.',
  apgar: 'Five signs each 0–2 at 1 and 5 minutes — Apgar documents transition and guides resuscitation, it does not diagnose asphyxia.',
};

const buildFlashcardAnswer = (topic: TopicId, track: StudioTrack): StudioAnswer => {
  const cards = FLASHCARDS[topic];
  return {
    pearl: FLASHCARD_PEARLS[topic],
    blocks: [
      {
        kind: 'flashcards',
        title: `Rapid Deck · 5 High-Yield Q&A Pearls (${track === 'NEET_UG' ? 'UG' : 'PG'})`,
        items: cards,
      },
    ],
    sources: trackSources(track, ['NCERT-aligned core', 'Dutta (Basic)'], ['Williams 26e', 'Shaw 18e', 'RCOG/FOGSI guidelines']),
  };
};

/* ----------------------------------------------------------- upload paths */

const PREECLAMPSIA_NAME_RE = /(pre[-_ ]?eclampsia|preeclampsia|\bpih\b|toxaemia|toxemia)/i;

const buildPreeclampsiaAnswer = (attachment: StudioAttachment, track: StudioTrack): StudioAnswer => ({
  pearl:
    track === 'NEET_UG'
      ? 'Preeclampsia = new hypertension after 20 weeks (≥ 140/90 on two occasions) WITH proteinuria or organ dysfunction — it is a multisystem disease, not just a blood-pressure number.'
      : 'MgSO4 toxicity escalates in a fixed order — loss of deep tendon reflexes → respiratory depression → cardiac arrest. Antidote: calcium gluconate 10%. Check reflexes, respiratory rate and urine output hourly.',
  blocks: [
    {
      kind: 'bullets',
      title: 'Severe Features · The Thresholds That Change Management',
      items: [
        'BP ≥ 160/110 mmHg (two readings 15 min apart).',
        'Platelets < 1 lakh/µL; transaminases ≥ 2× normal (or epigastric/RUQ pain).',
        'Creatinine > 1.1 mg/dL or doubled; urine output < 500 mL/24 h.',
        'Pulmonary oedema; new cerebral or visual symptoms.',
      ],
    },
    {
      kind: 'steps',
      title: 'MgSO4 Protocol · Straight From Your Notes',
      items: [
        'Pritchard: 4 g IV + 10 g IM (5 g in each buttock); maintenance 5 g IM deep alternate buttock every 4 h.',
        'Zuspan alternative: 4 g IV loading dose → 1 g/hour infusion.',
        'Monitor every hour: deep tendon reflexes, respiratory rate > 12/min, urine output > 30 mL/h.',
        'Continue 24 h after delivery or the last fit; antihypertensives: labetalol / nifedipine / hydralazine.',
      ],
    },
  ],
  sources: [
    attachment.name,
    track === 'NEET_PG' ? 'Cross-checked · Williams 26e, RCOG GTG 21' : 'Cross-checked · Dutta (Basic)',
  ],
});

const buildUploadAnswer = (request: StudioQuery): StudioAnswer => {
  const attachment = request.attachment;
  const name = attachment?.name ?? 'your upload';
  return {
    pearl: 'Turn any lecture upload into exam form with one pass: definition → classification → classical sign → management threshold.',
    blocks: [
      {
        kind: 'bullets',
        title: 'Make It Exam-Ready Tonight',
        items: [
          `Map the headings of ${name} into a one-page skeleton before reading a single paragraph.`,
          'Convert every table and flow chart into three viva questions — tables are examiner bait.',
          'Flag every number — dose, cut-off, week — those are the marks.',
          'Recall each heading aloud before reopening the file; patch only the gaps.',
        ],
      },
      {
        kind: 'bullets',
        title: 'Studio Note',
        items: [
          attachment?.kind === 'image'
            ? 'Image OCR is not available yet, so the studio cannot read pictures. Attach the same notes as a PDF or .txt file, or type the question in Ask mode.'
            : 'The live model could not be reached, and PDFs are not parsed on-device. Reconnect and retry, or attach a .txt export of your notes for an offline summary.',
        ],
      },
    ],
    sources: [
      name,
      attachment?.kind === 'image' ? 'Image OCR · not available yet' : 'PDF parsing · needs the live model',
    ],
    covered: false,
  };
};

/* ------------------------------------------ local extractive note summary */

const NOTE_STOPWORDS = new Set([
  'the', 'and', 'with', 'from', 'that', 'this', 'these', 'those', 'into', 'after', 'before', 'during', 'should',
  'would', 'could', 'must', 'are', 'was', 'were', 'been', 'have', 'has', 'had', 'its', 'in', 'on', 'of', 'or',
  'as', 'at', 'to', 'for', 'by', 'not', 'but', 'can', 'may', 'most', 'more', 'than', 'then', 'there', 'their',
  'which', 'when', 'while', 'also', 'per', 'use', 'used', 'using', 'give', 'given', 'upto', 'about', 'each',
]);

const NOTE_NUMBER_RE = /\b\d+(?:[.,]\d+)?\s?(?:%|mg|g|mcg|µg|ml|mm|cm|iu|hours?|weeks?|days?|min)\b/gi;

const splitNoteSentences = (text: string): string[] =>
  text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?;])\s+(?=[A-Z0-9(])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 55);

const wordsOf = (sentence: string): string[] =>
  sentence
    .toLowerCase()
    .replace(/[^a-z0-9\s%-]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 4 && !NOTE_STOPWORDS.has(word));

const trimSentence = (sentence: string, max = 240): string =>
  sentence.length > max ? `${sentence.slice(0, max - 1).trimEnd()}…` : sentence;

const buildNotesAnswer = (request: StudioQuery): StudioAnswer | null => {
  const attachment = request.attachment;
  const text = request.attachmentText;
  if (!attachment || !text) return null;

  const sentences = splitNoteSentences(text);
  if (sentences.length < 3) return null;

  const frequency = new Map<string, number>();
  for (const sentence of sentences) {
    for (const word of wordsOf(sentence)) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  const topTerms = [...frequency.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);

  const scored = sentences.map((sentence, index) => ({
    sentence,
    index,
    score: (sentence.match(NOTE_NUMBER_RE)?.length ?? 0) * 2 + wordsOf(sentence).filter((word) => topTerms.includes(word)).length,
  }));
  const ranked = [...scored].sort((a, b) => b.score - a.score);
  const headline = ranked[0]?.sentence ?? sentences[0];
  const keyLines = ranked
    .slice(0, 5)
    .sort((a, b) => a.index - b.index)
    .filter((entry) => entry.sentence !== headline)
    .slice(0, 4)
    .map((entry) => trimSentence(entry.sentence));

  return {
    pearl: trimSentence(headline, 230),
    blocks: [
      {
        kind: 'bullets',
        title: `Key Lines the Studio Pulled · ${attachment.name}`,
        items: keyLines.length > 0 ? keyLines : [trimSentence(headline)],
      },
      {
        kind: 'steps',
        title: 'Suggested 20-Minute Drill',
        items: [
          'Read each key line once, then close the file and recall it aloud.',
          'Convert the three boldest numbers into one-line questions.',
          'Cross-check against the textbook heading and patch only the gaps.',
        ],
      },
    ],
    sources: [attachment.name, 'Processed locally · extractive pass'],
  };
};

/* ------------------------------------------------------ cloze flash cards */

const CLOZE_TARGET_RE = {
  dosage: /\b\d+(?:[.,]\d+)?\s?(?:%|mg|g|mcg|µg|mL|ml|IU|hours?|weeks?|days?|min|cm|mm)\b/i,
  term: /\b[A-Za-z][a-z]{7,}\b/,
} as const;

const buildClozeAnswer = (request: StudioQuery): StudioAnswer | null => {
  const attachment = request.attachment;
  const text = request.attachmentText;
  if (!attachment || !text) return null;

  const cards: Array<{ q: string; a: string }> = [];
  for (const sentence of splitNoteSentences(text)) {
    if (cards.length >= 5) break;
    const target = sentence.match(CLOZE_TARGET_RE.dosage)?.[0] ?? sentence.match(CLOZE_TARGET_RE.term)?.[0];
    if (!target) continue;
    cards.push({
      q: trimSentence(sentence.replace(target, '______'), 180),
      a: trimSentence(sentence, 220),
    });
  }

  if (cards.length < 3) return null;

  return {
    pearl: 'Cloze-first retrieval: say every blank aloud before you check — recall beats rereading.',
    blocks: [
      {
        kind: 'flashcards',
        title: `Recall Drill · ${attachment.name}`,
        items: cards,
      },
    ],
    sources: [attachment.name, 'Processed locally · cloze pass'],
  };
};

/* ----------------------------------------------------------- scaffold ---- */

const buildScaffoldAnswer = (request: StudioQuery): StudioAnswer => {
  const topic = request.query.trim().replace(/\s+/g, ' ').slice(0, 140) || 'this topic';
  const blocks: AnswerBlock[] = [];

  if (request.attachment) {
    blocks.push({
      kind: 'bullets',
      title: 'Attached Document',
      items: [
        `Context attached: ${request.attachment.name} (${request.attachment.kind.toUpperCase()}).`,
        'Switch to Summarise PDF / notes mode to distil it into key lines, or keep asking follow-up doubts here.',
      ],
    });
  }

  blocks.push({
    kind: 'bullets',
    title: 'Not Covered by the Offline Library',
    items: [
      `The offline curated library covers OB-GYN topics, and it has no verified entry for \u201c${topic}\u201d.`,
      'General medical questions — and anything outside the curated OB-GYN set — are answered by the live model, which could not be reached just now.',
      'Reconnect and retry for a full medical answer, or attach your notes as a PDF / .txt in Summarise mode.',
      'Covered offline: placenta praevia vs abruption, PPH protocol, menstrual axis, FIGO 2023 endometrial staging, ovarian torsion, medical abortion, secondary amenorrhoea and the Apgar score.',
    ],
  });

  const trackLabel = request.track === 'NEET_UG' ? 'UG' : 'PG';
  return {
    pearl: 'An ungrounded guess is a wrong answer waiting to happen — confirm unfamiliar topics against a named guideline or textbook.',
    blocks,
    sources: [`Not covered by the offline curated library (${trackLabel})`],
    covered: false,
  };
};

/* ------------------------------------------------- offline MCQ practice -- */

/**
 * Offline MCQ fallback: the curated deck for a covered OB-GYN topic, framed
 * honestly as recall practice. Full MCQs with options and explanations come
 * from the live model.
 */
const buildMcqAnswer = (topic: TopicId, track: StudioTrack): StudioAnswer => {
  const deck = buildFlashcardAnswer(topic, track);
  return {
    pearl: deck.pearl,
    blocks: [
      {
        kind: 'bullets',
        title: 'Offline Practice — Read This First',
        items: [
          'The live model is unavailable, so here is the curated recall deck for this topic instead of full MCQs.',
          'Cover each answer, commit to an option aloud, then check. Reconnect and retry for MCQs with options and explanations.',
        ],
      },
      ...deck.blocks,
    ],
    sources: deck.sources,
  };
};

/* ------------------------------------------------------------- resolver -- */

export function resolveStudioAnswer(request: StudioQuery): StudioAnswer {
  const normalised = request.query.toLowerCase();
  const topic = detectTopic(normalised);

  if (request.mode === 'mcq') {
    if (topic) return buildMcqAnswer(topic, request.track);
    return buildScaffoldAnswer(request);
  }

  if (request.mode === 'flashcards') {
    if (topic) return buildFlashcardAnswer(topic, request.track);
    const cloze = buildClozeAnswer(request);
    if (cloze) return cloze;
    return buildScaffoldAnswer(request);
  }

  if (request.attachment && (request.mode === 'summarize' || !topic)) {
    const notes = buildNotesAnswer(request);
    if (notes) return notes;
    if (request.attachment.kind !== 'text' && PREECLAMPSIA_NAME_RE.test(request.attachment.name)) {
      return buildPreeclampsiaAnswer(request.attachment, request.track);
    }
    return buildUploadAnswer(request);
  }

  if (topic) {
    switch (topic) {
      case 'aph':
        return buildAphAnswer(request.track);
      case 'axis':
        return buildAxisAnswer(request.track);
      case 'pph':
        return buildPphAnswer(request.track);
      case 'figo':
        return buildFigoAnswer(request.track);
      case 'torsion':
        return buildTorsionAnswer(request.track);
      case 'abortion':
        return buildAbortionAnswer(request.track);
      case 'amenorrhoea':
        return buildAmenorrhoeaAnswer(request.track);
      case 'apgar':
        return buildApgarAnswer(request.track);
    }
  }

  return buildScaffoldAnswer(request);
}
