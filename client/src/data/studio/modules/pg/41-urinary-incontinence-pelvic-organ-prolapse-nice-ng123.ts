import type { StudioModule } from '@/data/studio/types';

/**
 * PG · Module 41 - Urinary Incontinence & Pelvic Organ Prolapse in Women: NICE NG123
 * ---------------------------------------------------------------------------
 * Source: NICE Guideline NG123 (2019), as reproduced in BJU International.
 *
 * Offline-first: every note, table, flashcard and MCQ ships in the client bundle.
 */

export const URINARY_INCONTINENCE_PELVIC_ORGAN_PROLAPSE_NICE_NG123_MODULE: StudioModule = {
  id: 'pg-mod-41-urinary-incontinence-pelvic-organ-prolapse-nice-ng123',
  track: 'NEET_PG',
  title: 'Urinary Incontinence & Pelvic Organ Prolapse in Women: NICE NG123',
  shortTitle: 'UI & Pelvic Organ Prolapse',
  summary:
    'Complete PG revision module on urinary incontinence and pelvic organ prolapse following NICE NG123 (2019). Features stress, urgency and mixed incontinence categorisation with treatment of the predominant symptom, POP-Q compartment assessment, bladder diary, urine dipstick and selective urodynamics, lifestyle measures, supervised pelvic floor muscle training, bladder training, pessaries, vaginal oestrogen, overactive bladder medicines, botulinum toxin and sacral nerve stimulation, stress incontinence surgery choices and procedures not to offer, compartment-specific prolapse surgery, combined surgery, and mesh complications with multidisciplinary team, registry and follow-up safeguards, with 15 active-recall flashcards and 10 clinical vignette MCQs.',
  tagline: 'Categorise the leak, stage the prolapse, train first, operate by shared choice.',
  highYield: true,
  weightage: 'Very High Yield',
  durationMinutes: 45,
  tags: [
    'NICE NG123',
    'Stress Incontinence',
    'Overactive Bladder',
    'Mixed Incontinence',
    'Pelvic Organ Prolapse',
    'POP-Q',
    'Pelvic Floor Muscle Training',
    'Bladder Diary',
    'Pessary',
    'Botulinum Toxin',
    'Colposuspension',
    'Mesh Complications',
  ],
  sourceTag: 'NICE Guideline NG123 (2019)',
  updatedAtISO: '2026-12-31T14:00:00.000Z',
  notes: [
    {
      id: 'categorise-first',
      heading: 'Categorise the Leak and Stage the Prolapse',
      intro:
        'NG123 starts with pattern recognition: stress, urgency or overactive bladder, or mixed incontinence, and anterior, apical or posterior prolapse recorded with POP-Q.',
      flow: [
        'History across urinary, vaginal, bowel and sexual domains',
        'Categorise stress, urgency or mixed incontinence',
        'Treat the predominant symptom first in mixed incontinence',
        'Examine compartments, atrophy, pelvic floor contraction and masses',
        'Record prolapse degree with POP-Q in specialist assessment',
        'Start conservative treatment before invasive options',
      ],
      bullets: [
        'Stress: leakage with cough, sneeze, exertion or lifting.',
        'Urgency or overactive bladder: sudden compelling urge, frequency and nocturia, with or without leakage.',
        'Mixed: both patterns; the predominant and most bothersome symptom leads treatment.',
        'Prolapse compartments: anterior vaginal wall, apical uterus or vault, posterior vaginal wall.',
        'Ask what outcome matters most and use validated symptom and quality-of-life questionnaires.',
      ],
      table: {
        head: ['Pattern', 'First move'],
        rows: [
          ['Stress or mixed', 'Supervised pelvic floor muscle training at least 3 months'],
          ['Urgency or mixed', 'Bladder training at least 6 weeks'],
          ['Stage 1 or 2 prolapse', 'Supervised training at least 16 weeks'],
          ['Symptomatic prolapse', 'Pessary alone or with training'],
        ],
      },
      pearls: [
        'Golden Pearl: in mixed incontinence, treat the predominant symptom first.',
        'POP-Q records anterior, central and posterior compartments, not only the obvious bulge.',
      ],
      trap: {
        title: 'Examiner trap - treating the visible bulge only',
        body: 'A prolapse can mask stress leakage or cause voiding difficulty, and leakage can persist after prolapse repair. Assess urinary, vaginal, bowel and sexual domains together.',
      },
      traps: [{ title: '• Calling detrusor overactivity the same as overactive bladder symptoms.' }],
    },
    {
      id: 'assessment-bundle',
      heading: 'Assessment: Diary, Dipstick, Residual and Selective Urodynamics',
      intro:
        'Baseline assessment is clinical and targeted. Invasive testing answers a management question; it is not routine.',
      flow: [
        'Bladder diary minimum 3 days',
        'Urine dipstick for blood, glucose, protein, leucocytes and nitrites',
        'Digital confirmation of pelvic floor contraction',
        'Post-void residual by bladder scan if voiding dysfunction or recurrent infection',
        'Urodynamics only for defined indications',
      ],
      bullets: [
        'Diary covers working and leisure variation.',
        'Midstream urine culture rules depend on symptoms plus leucocytes and nitrites.',
        'No routine pad test, cystoscopy, imaging, Q-tip, Bonney, Marshall or Fluid-Bridge test.',
        'No cystometry before primary surgery when stress or stress-predominant mixed incontinence is clear from history and demonstrated leakage.',
        'Cystometry before stress surgery for urge-predominant or unclear type, voiding dysfunction, anterior or apical prolapse, or previous stress surgery.',
        'No routine imaging for prolapse detected on examination; repeat standing or squatting if symptoms are unexplained.',
      ],
      table: {
        head: ['Test', 'Use'],
        rows: [
          ['Bladder diary', 'Minimum 3 days at initial assessment'],
          ['Dipstick', 'All women presenting with incontinence'],
          ['Bladder scan residual', 'Voiding dysfunction or recurrent urinary tract infection'],
          ['Urodynamics', 'Selective, before defined surgery or invasive overactive bladder treatment'],
        ],
      },
      pearls: [
        'Golden Pearl: bladder scan is preferred over catheterisation for post-void residual.',
        'Haematuria or recurrent unexplained infection needs the suspected cancer pathway.',
      ],
      trap: {
        title: 'Examiner trap - urodynamics for everyone',
        body: 'NG123 specifically avoids cystometry before primary surgery in clear stress or stress-predominant mixed incontinence.',
      },
      traps: [{ title: '• Imaging a prolapse that examination has already documented.' }],
    },
    {
      id: 'conservative-ui',
      heading: 'Conservative Treatment of Incontinence',
      intro:
        'Lifestyle measures and training are first-line treatment, not a waiting room before real treatment.',
      flow: [
        'Caffeine reduction trial in overactive bladder',
        'Modify high or low fluid intake',
        'Weight loss if BMI greater than 30',
        'Supervised pelvic floor training for stress or mixed leakage',
        'Bladder training for urgency or mixed leakage',
        'Continue training if beneficial',
      ],
      bullets: [
        'Pelvic floor programme: at least 8 contractions, 3 times per day, supervised for at least 3 months.',
        'Bladder training: minimum 6 weeks; combine with medicine if frequency remains troublesome.',
        'No routine biofeedback with perineometry or electromyography, and no routine electrical stimulation.',
        'Containment products are coping or adjuncts, not treatment, with review at least once a year if long term.',
        'Catheters are for retention causing incontinence, infection or renal dysfunction that cannot otherwise be corrected.',
      ],
      pearls: [
        'Golden Pearl: 8 contractions, 3 times daily, supervised for at least 3 months.',
        'Pads manage leakage; they do not treat incontinence.',
      ],
      trap: {
        title: 'Examiner trap - unsupervised leaflet as first-line care',
        body: 'The recommendation is supervised pelvic floor muscle training after digital confirmation of contraction.',
      },
      traps: [{ title: '• Offering complementary therapies for incontinence or overactive bladder.' }],
    },
    {
      id: 'oab-medicines',
      heading: 'Overactive Bladder Medicines and Review',
      intro:
        'Choose the lowest acquisition cost anticholinergic, counsel on delayed benefit and cognition uncertainty, and review at 4 weeks.',
      flow: [
        'Explain benefit, adverse effects and 4-week onset',
        'Check emptying, cognition and anticholinergic load',
        'Lowest acquisition cost anticholinergic',
        'Review at 4 weeks',
        'Switch dose or medicine if ineffective or intolerable',
        'Refer if medicines fail or are not tolerated',
      ],
      bullets: [
        'Do not offer flavoxate, propantheline or imipramine.',
        'Do not offer immediate-release oxybutynin to older women at risk of sudden physical or mental deterioration.',
        'Transdermal treatment when oral medicines cannot be tolerated; mirabegron follows its technology appraisal.',
        'Desmopressin only specifically for troublesome nocturia, avoiding women over 65 years with cardiovascular disease or hypertension.',
        'Vaginal oestrogen for overactive bladder symptoms with postmenopausal vaginal atrophy; systemic hormone therapy is not a treatment for incontinence.',
        'Long-term review every 12 months, or every 6 months over 75 years.',
      ],
      pearls: [
        'Golden Pearl: review every new overactive bladder medicine at 4 weeks.',
        'Dry mouth and constipation may signal the anticholinergic is starting to work.',
      ],
      trap: {
        title: 'Examiner trap - duloxetine first-line for stress leakage',
        body: 'Duloxetine is not first-line and not routinely second-line; it is an option when medicine is preferred to surgery or surgery is unsuitable.',
      },
      traps: [{ title: '• Forgetting total anticholinergic load and dementia risk.' }],
    },
    {
      id: 'invasive-oab',
      heading: 'Invasive Overactive Bladder Treatment',
      intro:
        'After non-surgical management including medicines fails, urodynamics and multidisciplinary review gate invasive options.',
      flow: [
        'Confirm detrusor overactivity or seek team advice',
        'Botulinum toxin type A after team review',
        'Percutaneous sacral nerve stimulation if toxin fails or catheter risk is unacceptable',
        'Augmentation cystoplasty only with self-catheterisation ability',
        'Urinary diversion as last resort',
      ],
      bullets: [
        'Botulinum toxin type A starts at 100 units; review within 12 weeks; subsequent dose may rise to 200 units.',
        'Start toxin only if the woman accepts clean intermittent catheterisation or a temporary indwelling catheter if voiding dysfunction develops.',
        'Do not offer botulinum toxin type B.',
        'Sacral nerve stimulation needs counselling on test stimulation, failure, revision and long-term commitment.',
        'Augmentation cystoplasty and urinary diversion need life-long follow-up.',
      ],
      pearls: [
        'Golden Pearl: 100 units first, 200 units later, review within 12 weeks.',
        'Willingness to self-catheterise is a condition of botulinum toxin treatment.',
      ],
      trap: {
        title: 'Examiner trap - toxin without catheter consent',
        body: 'Significant voiding dysfunction is a recognised risk; acceptance of catheterisation must be explicit before treatment.',
      },
      traps: [{ title: '• Offering urinary diversion before less invasive options are considered.' }],
    },
    {
      id: 'stress-surgery',
      heading: 'Stress Incontinence Surgery: Choice and Prohibitions',
      intro:
        'When non-surgical management fails, shared decision-making with a patient decision aid offers colposuspension, autologous fascial sling or retropubic mesh sling with safeguards.',
      bullets: [
        'Colposuspension may be open or laparoscopic.',
        'Autologous rectus fascial sling uses the woman\'s own tissue.',
        'Retropubic mid-urethral mesh sling is permanent, complete removal might not be possible, and type 1 macroporous polypropylene is used.',
        'Transobturator approach only when retropubic approach should be avoided; top-down and single-incision short slings only in trials.',
        'Urethral bulking is permanent injectable material, may need repeat injection, and is less effective with effects wearing off.',
        'Artificial sphincter only after previous surgery has failed.',
        'Follow-up within 6 months, with vaginal examination for mesh exposure after a mesh sling.',
      ],
      table: {
        head: ['Offer or consider', 'Do not offer for stress incontinence'],
        rows: [
          ['Colposuspension', 'Anterior colporrhaphy'],
          ['Autologous rectus fascial sling', 'Needle suspension'],
          ['Retropubic mid-urethral mesh sling with safeguards', 'Paravaginal defect repair'],
          ['Urethral bulking when alternatives unsuitable', 'Porcine dermis sling'],
          ['Artificial sphincter after failed surgery', 'Marshall-Marchetti-Krantz procedure'],
        ],
      },
      pearls: [
        'Golden Pearl: anterior colporrhaphy treats anterior prolapse, not stress incontinence.',
        'Registry consent and outcomes for at least 5 years are part of surgical care.',
      ],
      trap: {
        title: 'Examiner trap - mesh without safeguards',
        body: 'Permanence, removal difficulty, long-term uncertainty, multidisciplinary review, written implant information and registry recording must be discussed.',
      },
      traps: [{ title: '• Offering a transobturator sling as the routine route.' }],
    },
    {
      id: 'prolapse-management',
      heading: 'Prolapse: Training, Pessary and Compartment Surgery',
      intro:
        'Prolapse care moves from lifestyle, training and pessary to compartment surgery chosen with a decision aid.',
      flow: [
        'Lifestyle: weight, heavy lifting and constipation',
        'Vaginal oestrogen if atrophy',
        'Training at least 16 weeks for stage 1 or 2',
        'Pessary alone or with training, removed every 6 months',
        'Surgery if symptoms persist or non-surgical care is declined',
      ],
      bullets: [
        'Uterine prolapse options include vaginal hysterectomy with or without sacrospinous fixation, sacrospinous hysteropexy, Manchester repair and sacro-hysteropexy with mesh safeguards.',
        'Vault prolapse options are vaginal sacrospinous fixation with sutures or sacrocolpopexy with mesh safeguards.',
        'Anterior repair without mesh and posterior repair without mesh are the standard compartment repairs.',
        'Mesh for recurrent anterior prolapse only after regional team review, risk discussion, adequate apical support or contraindicated abdominal approach.',
        'Colpocleisis is considered when penetrative vaginal sex is not intended and operative risk is increased.',
        'Review 6 months after prolapse surgery with vaginal examination and mesh check if relevant.',
      ],
      pearls: [
        'Golden Pearl: anterior and posterior repairs are offered without mesh.',
        'Do not offer preventive continence surgery to a continent woman having prolapse surgery.',
      ],
      trap: {
        title: 'Examiner trap - Manchester repair and future pregnancy',
        body: 'Uterus-preserving choices need regional team review when future children are wished for, and Manchester repair is not offered in that situation.',
      },
      traps: [{ title: '• Leaving a pessary unchecked because the woman feels well.' }],
    },
    {
      id: 'combined-mesh',
      heading: 'Combined Surgery and Mesh Complications',
      intro:
        'Concurrent prolapse and stress surgery may be considered for anterior or apical prolapse with stress leakage, while new symptoms after mesh need a specialist pathway.',
      bullets: [
        'Explain uncertainty beyond 1 year and that stress leakage might persist after combined surgery.',
        'Warn continent women having anterior or apical repair about new postoperative incontinence.',
        'Mesh complication symptoms include pain, discharge, bleeding, dyspareunia, recurrent infection, retention, bowel symptoms and infection.',
        'Specialist assessment records mesh type, site and dates, examines for exposure or extrusion and localises pain.',
        'Confirmed complications go to a regional centre, national registry and regulator reporting.',
        'Exposure smaller than 1 cm2 without other symptoms may be discussed for topical oestrogen with review within 3 months.',
        'Removal counselling covers uncertain relief, organ injury, worse pain, incomplete removal and recurrence.',
      ],
      pearls: [
        'Golden Pearl: new pain, bleeding, discharge or voiding difficulty after mesh is a mesh complication until assessed.',
        'Partial removal might improve symptoms as much as complete removal, with different recurrence risks.',
      ],
      trap: {
        title: 'Examiner trap - promising complete mesh removal',
        body: 'Complete removal might not be possible and does not guarantee symptom relief.',
      },
      traps: [{ title: '• Managing confirmed mesh complications without regional team input.' }],
    },
    {
      id: 'last-minute-pearls-and-examiner-traps',
      heading: 'Last-Minute Examination Pearls & Examiner Traps',
      intro: 'Fifteen rapid-fire points to lock in before the exam.',
      pearls: [
        'Stress, urgency or mixed: treat the predominant symptom first.',
        'Bladder diary minimum 3 days.',
        'Dipstick for blood, glucose, protein, leucocytes and nitrites.',
        'Residual by bladder scan for voiding dysfunction or recurrent infection.',
        'No routine pad test, cystoscopy or imaging.',
        'Stress training at least 3 months, 8 contractions 3 times daily.',
        'Bladder training at least 6 weeks.',
        'Stage 1 or 2 prolapse training at least 16 weeks.',
        'Pessary removal at least every 6 months.',
        'BMI greater than 30: weight-loss advice.',
        'Medicine review at 4 weeks; switch if ineffective or intolerable.',
        'No flavoxate, propantheline or imipramine.',
        'Botulinum toxin 100 units, then up to 200 units, with catheter acceptance.',
        'Stress surgery: colposuspension, fascial sling or retropubic mesh sling with safeguards.',
        'Anterior and posterior prolapse repair without mesh; no preventive continence surgery if continent.',
      ],
      traps: [
        { title: '• Urodynamics before clear primary stress surgery.' },
        { title: '• Pads or catheters presented as treatment.' },
        { title: '• Anterior colporrhaphy offered for stress incontinence.' },
        { title: '• Mesh offered without registry, team review and permanence counselling.' },
      ],
    },
  ],

  flashcards: [
    { id: 'm41-f1', front: 'How is urinary incontinence categorised at initial assessment?', back: 'Stress, mixed, or urgency incontinence or overactive bladder. Start treatment on that basis and treat the predominant symptom first in mixed incontinence.' },
    { id: 'm41-f2', front: 'Minimum bladder diary duration?', back: 'A minimum of 3 days, covering variation in usual activities such as working and leisure days.' },
    { id: 'm41-f3', front: 'What does urine dipstick test for in incontinence?', back: 'Blood, glucose, protein, leucocytes and nitrites, in all women presenting with urinary incontinence.' },
    { id: 'm41-f4', front: 'When is post-void residual measured, and how?', back: 'For voiding dysfunction or recurrent urinary tract infection, preferably by bladder scan rather than catheterisation.' },
    { id: 'm41-f5', front: 'First-line treatment for stress or mixed incontinence?', back: 'Supervised pelvic floor muscle training for at least 3 months, at least 8 contractions performed 3 times per day, continued if beneficial.' },
    { id: 'm41-f6', front: 'First-line treatment for urgency or mixed incontinence?', back: 'Bladder training for a minimum of 6 weeks, combined with an overactive bladder medicine if frequency remains troublesome.' },
    { id: 'm41-f7', front: 'Pelvic floor training duration for stage 1 or 2 prolapse?', back: 'Consider supervised training for at least 16 weeks as a first option for symptomatic POP-Q stage 1 or stage 2 prolapse.' },
    { id: 'm41-f8', front: 'How often must a prolapse pessary be removed?', back: 'At least once every 6 months to prevent serious complications, with clinic review every 6 months for women at risk.' },
    { id: 'm41-f9', front: 'Which medicines must not be offered for overactive bladder?', back: 'Flavoxate, propantheline and imipramine. Avoid immediate-release oxybutynin in older women at risk of sudden deterioration.' },
    { id: 'm41-f10', front: 'When are overactive bladder medicines reviewed?', back: 'At 4 weeks after starting, earlier if adverse effects are intolerable, and again 4 weeks after a dose or medicine change.' },
    { id: 'm41-f11', front: 'Botulinum toxin type A dose and condition of use?', back: 'Start at 100 units, review within 12 weeks, may increase subsequent doses to 200 units. The woman must accept clean intermittent catheterisation or a temporary catheter if voiding dysfunction develops.' },
    { id: 'm41-f12', front: 'Surgical choices for stress incontinence after conservative failure?', back: 'Colposuspension, autologous rectus fascial sling, or retropubic mid-urethral mesh sling with safeguards, chosen through shared decision-making.' },
    { id: 'm41-f13', front: 'Procedures not to offer for stress incontinence?', back: 'Anterior colporrhaphy, needle suspension, paravaginal defect repair, porcine dermis sling and Marshall-Marchetti-Krantz procedure.' },
    { id: 'm41-f14', front: 'Standard surgery for anterior and posterior prolapse?', back: 'Anterior repair without mesh for anterior vaginal wall prolapse and posterior vaginal repair without mesh for posterior prolapse.' },
    { id: 'm41-f15', front: 'Can preventive continence surgery be added for a continent woman?', back: 'No. Do not offer surgery to prevent incontinence in women having prolapse surgery who do not have incontinence; warn about possible new postoperative leakage.' },
  ],

  mcqs: [
    {
      id: 'm41-q1',
      stem: 'A woman leaks on coughing and also has urgency, but stress leakage is clearly predominant and demonstrated on examination. Before primary stress surgery, what is correct?',
      options: ['Multichannel cystometry is mandatory', 'Do not perform cystometry before primary surgery in this clear pattern', 'Pad testing is required', 'Cystoscopy is required'],
      answerIndex: 1,
      explanation: 'NG123 avoids cystometry before primary surgery when stress or stress-predominant mixed incontinence is diagnosed from history and demonstrated leakage.',
    },
    {
      id: 'm41-q2',
      stem: 'What is the minimum bladder diary duration in initial assessment?',
      options: ['1 day', '2 days', '3 days', '14 days'],
      answerIndex: 2,
      explanation: 'Use a bladder diary for a minimum of 3 days covering working and leisure variation.',
    },
    {
      id: 'm41-q3',
      stem: 'A woman with stress incontinence starts supervised pelvic floor muscle training. Which programme matches NG123?',
      options: ['At least 8 contractions, 3 times per day, for at least 3 months', 'Daily training for 2 weeks only', 'Electrical stimulation routinely added', 'Training only after surgery'],
      answerIndex: 0,
      explanation: 'Supervised training for at least 3 months is first-line, with at least 8 contractions performed 3 times per day.',
    },
    {
      id: 'm41-q4',
      stem: 'A woman with urgency incontinence has troublesome frequency. First-line bladder training should last at least:',
      options: ['1 week', '2 weeks', '6 weeks', '16 weeks'],
      answerIndex: 2,
      explanation: 'Bladder training lasting a minimum of 6 weeks is first-line for urgency or mixed incontinence.',
    },
    {
      id: 'm41-q5',
      stem: 'Which medicine should not be offered for overactive bladder?',
      options: ['Lowest acquisition cost anticholinergic', 'Mirabegron under its technology appraisal', 'Transdermal treatment if oral therapy is not tolerated', 'Flavoxate'],
      answerIndex: 3,
      explanation: 'Do not offer flavoxate, propantheline or imipramine for urinary incontinence or overactive bladder.',
    },
    {
      id: 'm41-q6',
      stem: 'A woman starts an overactive bladder medicine and has suboptimal improvement. When should she be reviewed and what next?',
      options: ['Review at 4 weeks and change dose or medicine', 'Review after 12 months only', 'Stop all treatment permanently', 'Proceed directly to urinary diversion'],
      answerIndex: 0,
      explanation: 'Review at 4 weeks; if improvement is suboptimal or adverse effects are intolerable, change dose or medicine and review again 4 weeks later.',
    },
    {
      id: 'm41-q7',
      stem: 'Before botulinum toxin type A for detrusor overactivity, the woman must accept:',
      options: ['Life-long indwelling catheterisation in every case', 'Possible clean intermittent catheterisation if voiding dysfunction develops', 'No follow-up', 'Botulinum toxin type B as an alternative'],
      answerIndex: 1,
      explanation: 'Treatment starts only if she is willing to self-catheterise regularly if needed, or accept a temporary indwelling catheter.',
    },
    {
      id: 'm41-q8',
      stem: 'Which procedure should not be offered to treat stress urinary incontinence?',
      options: ['Colposuspension', 'Autologous rectus fascial sling', 'Anterior colporrhaphy', 'Retropubic mid-urethral mesh sling with safeguards'],
      answerIndex: 2,
      explanation: 'Anterior colporrhaphy is listed among procedures not to offer for stress incontinence; anterior repair without mesh is for anterior prolapse.',
    },
    {
      id: 'm41-q9',
      stem: 'A woman has symptomatic POP-Q stage 2 prolapse and prefers non-surgical care. Which option is a first option?',
      options: ['Supervised pelvic floor training for at least 16 weeks', 'Routine imaging before any treatment', 'Preventive continence surgery', 'Systemic hormone therapy as sole treatment'],
      answerIndex: 0,
      explanation: 'Consider supervised pelvic floor muscle training for at least 16 weeks for symptomatic stage 1 or stage 2 prolapse; a pessary is another option.',
    },
    {
      id: 'm41-q10',
      stem: 'A continent woman is having surgery for apical prolapse. What should be offered regarding continence surgery?',
      options: ['Routine preventive continence surgery', 'No preventive surgery, with warning that new incontinence can develop', 'Artificial sphincter', 'Needle suspension'],
      answerIndex: 1,
      explanation: 'Do not offer preventive incontinence surgery to continent women having prolapse surgery, but explain the risk of postoperative incontinence.',
    },
  ],
};
