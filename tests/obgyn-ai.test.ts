import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { obgynAiService } from '../server/src/modules/ai/obgyn.service';
import { retrieveObgynModule } from '../server/src/data/obgynModuleRetrieval';
import { OBGYN_MODULE_CORPUS } from '../server/src/data/obgynModuleCorpus';
import { resolveStudioAnswer } from '../client/src/data/content/obgynAiDemoContent';

const ask = (prompt: string, track: 'UG' | 'PG' = 'PG', mode: 'ask' | 'flashcards' | 'summarize_pdf' = 'ask') =>
  obgynAiService.assist({ prompt, track, mode }, null, 'test-request');

const hasAny = (text: string, terms: readonly string[]): boolean => terms.some((term) => text.includes(term));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('grounded OBGYN module corpus', () => {
  it('ships all 45 finalized modules with their titles in sync with the app content', () => {
    const root = process.cwd();
    const index = JSON.parse(readFileSync(join(root, 'client', 'src', 'data', 'final-modules', 'index.json'), 'utf8')) as Array<{
      num: string;
      title: string;
    }>;

    expect(OBGYN_MODULE_CORPUS).toHaveLength(45);
    expect(index).toHaveLength(45);
    for (const entry of index) {
      const module = OBGYN_MODULE_CORPUS.find((candidate) => candidate.num === entry.num);
      expect(module, `module ${entry.num}`).toBeDefined();
      expect(module?.title).toBe(entry.title);
    }
  });

  it('retrieves the right module for common paraphrases and rejects unrelated questions', () => {
    const cases: Array<[string, string]> = [
      ['What is the management of OHSS?', '14'],
      ['How is fetal growth restriction managed?', '02'],
      ['TORCH infections in pregnancy', '01'],
      ['What is the management of umbilical cord prolapse?', '15'],
      ['HIV in pregnancy management', '19'],
      ['normal labor stages and management', '36'],
      ['RCOG GTG 5 ovarian hyperstimulation', '14'],
    ];
    for (const [query, expectedNum] of cases) {
      expect(retrieveObgynModule(query)?.module.num, query).toBe(expectedNum);
    }

    expect(retrieveObgynModule('What is the treatment for Martian fever?')).toBeNull();
    expect(retrieveObgynModule('Dose of misoprostol for medical abortion')).toBeNull();
    expect(retrieveObgynModule('What is the Apgar score components and interpretation?')).toBeNull();
  });
});

describe('topic routing does not let a broad vault matcher hijack a module question', () => {
  it('routes premenstrual syndrome to the PMDD module, not the menstrual-axis topic', async () => {
    const result = await ask('Premenstrual syndrome PMDD management');
    expect(result.sourceTag).toMatch(/Module 24/);
    expect(result.answer).toMatch(/PMS|PMDD|premenstrual/i);
  });

  it('routes placenta praevia/accreta and endometrial hyperplasia to their modules', async () => {
    const accreta = await ask('Placenta praevia and accreta management');
    expect(accreta.sourceTag).toMatch(/Module 03/);
    const hyperplasia = await ask('Endometrial hyperplasia treatment');
    expect(hyperplasia.sourceTag).toMatch(/Module 05/);
  });

  it('routes prevention of PPH and FIGO preconception care to their modules', async () => {
    const prevention = await ask('Anemia in pregnancy and prevention of PPH');
    expect(prevention.sourceTag).toMatch(/Module 33/);
    const preconception = await ask('Preconception care to prevent preterm birth FIGO 2025');
    expect(preconception.sourceTag).toMatch(/Module 34/);
  });
});

describe('curated clinical vault accuracy', () => {
  it('answers PCOS ovulation induction with the letrozole dose', async () => {
    const result = await ask('What is the first-line treatment for PCOS ovulation induction and what dose?');
    expect(result.meta.engine).toBe('curated');
    expect(result.answer.toLowerCase()).toContain('letrozole');
    expect(result.answer).toMatch(/2\.5\s*[-–—]\s*5\s*mg|2\.5 mg|5 mg/i);
    expect(result.answer).not.toMatch(/Structure .*the examiner/i);
    expect(result.answer).not.toMatch(/[🎯🧠⚡🧬]/);
    expect(result.answer.toLowerCase()).toContain('letrozole');
  });

  it('uses the full FIGO 2023 endometrial staging subcategories', async () => {
    const result = await ask('FIGO endometrial cancer staging summary');
    expect(result.meta.engine).toBe('curated');
    for (const stage of ['IA1', 'IA2', 'IA3', 'IB', 'IC', 'IIA', 'IIB', 'IIC', 'IIIA1', 'IIIB1', 'IIIC1', 'IIIC2', 'IVA', 'IVB', 'IVC']) {
      expect(result.answer, stage).toContain(stage);
    }
    expect(result.answer).toContain('IVC');
  });

  it('covers ovarian torsion with the do-not-miss diagnosis points', async () => {
    const result = await ask('What is the management of ovarian torsion?');
    expect(result.answer.toLowerCase()).toContain('ovarian torsion');
    expect(result.answer.toLowerCase()).toContain('laparoscop');
    expect(result.answer.toLowerCase()).toContain('detorsion');
    expect(result.answer.toLowerCase()).toMatch(/doppler.{0,120}(not|does not|never).{0,60}exclude|absence of doppler flow.{0,80}not exclude/i);
    expect(result.references.length).toBeGreaterThan(0);
  });

  it('answers the misoprostol medical abortion dose accurately', async () => {
    const result = await ask('Dose of misoprostol for medical abortion');
    expect(result.answer.toLowerCase()).toContain('mifepristone');
    expect(result.answer).toContain('800');
    expect(result.answer).toMatch(/24\s*[-–—]\s*48\s*h/i);
    expect(result.answer.toLowerCase()).toContain('misoprostol');
  });

  it('covers secondary amenorrhoea causes and initial work-up', async () => {
    const result = await ask('Causes of secondary amenorrhoea');
    expect(result.answer.toLowerCase()).toContain('pregnancy');
    expect(result.answer.toLowerCase()).toMatch(/prolactin/);
    expect(result.answer.toLowerCase()).toMatch(/tsh|thyroid/);
    expect(result.answer.toLowerCase()).toMatch(/pcos|polycystic/);
    expect(result.answer.toLowerCase()).toMatch(/asherman|outflow/);
  });

  it('gives the five Apgar components with their 0-2 scoring anchors', async () => {
    const result = await ask('What is the Apgar score components and interpretation?');
    for (const component of ['Appearance', 'Pulse', 'Grimace', 'Activity', 'Respiration']) {
      expect(result.answer, component).toContain(component);
    }
    expect(result.answer).toContain('0-2');
    expect(result.answer).toMatch(/1\s*min/i);
    expect(result.answer).toMatch(/5\s*min/i);
    expect(result.answer.toLowerCase()).toMatch(/not.{0,80}(diagnos|asphyxia)/);
  });
});

describe('grounded module answers replace the generic scaffold', () => {
  it('answers OHSS management from the RCOG GTG 5 module', async () => {
    const result = await ask('What is the management of OHSS?');
    expect(result.meta.engine).toBe('curated');
    expect(result.answer).toContain('OHSS');
    expect(result.answer.toLowerCase()).toMatch(/outpatient|admission/);
    expect(result.answer.toLowerCase()).toMatch(/thromboprophylaxis|lmwh|thrombosis/);
    expect(result.answer.toLowerCase()).toMatch(/paracentesis|ascites|fluid/);
    expect(result.references.some((ref) => /RCOG.*(5|OHSS)/i.test(ref))).toBe(true);
    expect(result.answer).not.toMatch(/Structure .*the examiner/i);
  });

  it('answers FGR management from SOGC 442 with surveillance and delivery principles', async () => {
    const result = await ask('How is fetal growth restriction managed?');
    expect(result.answer).toContain('Fetal Growth Restriction');
    expect(result.answer).toMatch(/Doppler|surveillance|delivery/i);
    expect(result.references.some((ref) => /SOGC.*442/i.test(ref))).toBe(true);
    expect(result.answer).not.toContain('Curated vault in this build');
  });

  it('answers TORCH infections from the TORCH module', async () => {
    const result = await ask('TORCH infections in pregnancy');
    expect(result.answer.toLowerCase()).toContain('toxoplasmosis');
    expect(result.answer.toLowerCase()).toContain('rubella');
    expect(result.answer.toLowerCase()).toContain('cytomegalovirus');
    expect(result.answer.toLowerCase()).toContain('herpes');
    expect(result.answer.toLowerCase()).toMatch(/syphilis|parvovirus/);
    expect(result.references.some((ref) => /TORCH/i.test(ref))).toBe(true);
  });

  it('answers cord prolapse from the RCOG GTG 50 module', async () => {
    const result = await ask('What is the management of umbilical cord prolapse?');
    expect(result.answer.toLowerCase()).toContain('cord');
    expect(result.answer.toLowerCase()).toMatch(/elevat|caesarean|cesarean|birth/);
    expect(result.references.some((ref) => /RCOG.*50/i.test(ref))).toBe(true);
  });

  it('answers HIV in pregnancy from the BHIVA 2025 module', async () => {
    const result = await ask('HIV in pregnancy management');
    expect(result.answer.toLowerCase()).toContain('antiretroviral');
    expect(result.answer.toLowerCase()).toMatch(/viral load|delivery|zidovudine/);
    expect(result.references.some((ref) => /BHIVA/i.test(ref))).toBe(true);
  });

  it('builds module flashcards instead of falling back to the scaffold', async () => {
    const result = await ask('OHSS flashcards', 'PG', 'flashcards');
    expect(result.answer).toContain('OHSS');
    expect(result.answer).toContain('|');
    expect(result.answer).not.toMatch(/Structure .*the examiner/i);
  });
});

describe('every finalized module is grounded across all 45 modules', () => {
  const probes: Array<[string, string]> = [
    ['TORCH infections in pregnancy', '01'],
    ['fetal growth restriction management', '02'],
    ['placenta praevia and accreta', '03'],
    ['endometrial cancer management', '04'],
    ['endometrial hyperplasia treatment', '05'],
    ['cervical intraepithelial neoplasia', '06'],
    ['colposcopy transformation zone', '07'],
    ['HPV vaccination', '08'],
    ['primary HPV screening LSIL HSIL', '09'],
    ['CIN treatment LEEP or conization', '10'],
    ['cancer pain ladder palliative care', '11'],
    ['sentinel lymph node in endometrial cancer follow up', '12'],
    ['postmenopausal ovarian cyst RCOG GTG 34', '13'],
    ['management of OHSS', '14'],
    ['umbilical cord prolapse', '15'],
    ['antenatal corticosteroids', '16'],
    ['group B streptococcus prophylaxis', '17'],
    ['assisted vaginal birth forceps', '18'],
    ['HIV in pregnancy management', '19'],
    ['hepatitis B in pregnancy', '20'],
    ['uterine leiomyosarcoma', '21'],
    ['gynae oncology radiotherapy complications', '22'],
    ['chronic pelvic pain', '23'],
    ['premenstrual syndrome PMDD', '24'],
    ['shoulder dystocia', '25'],
    ['breech presentation ECV', '26'],
    ['obesity in pregnancy', '27'],
    ['breast cancer in pregnancy', '28'],
    ['bladder pain syndrome', '29'],
    ['cardiovascular disease in pregnancy ESC 2025', '30'],
    ['heart failure in pregnancy SMFM', '31'],
    ['pregnancy and heart disease ACOG PB 212', '32'],
    ['anemia in pregnancy prevention of PPH', '33'],
    ['preconception care preterm birth FIGO', '34'],
    ['preconception care guideline 2026', '35'],
    ['normal labor stages and management', '36'],
    ['antenatal fetal surveillance SOGC 441', '37'],
    ['antenatal fetal surveillance StatPearls', '38'],
    ['precocious puberty', '39'],
    ['physiology of puberty', '40'],
    ['urinary incontinence pelvic organ prolapse NICE NG123', '41'],
    ["EAU urinary incontinence pocket guidelines duloxetine", '42'],
    ["ACOG committee opinion 603 uncomplicated stress urinary incontinence urodynamics", '43'],
    ["comprehensive abortion care India amendment act 2021 medical board confidentiality", '44'],
    ["SUFU AUGS ICS female stress urinary incontinence minimum data set", '45'],
  ];

  it('retrieves the intended module for a representative query for all 45 modules', () => {
    expect(probes).toHaveLength(45);
    for (const [query, expected] of probes) {
      expect(retrieveObgynModule(query)?.module.num, query).toBe(expected);
    }
  });

  it('serves a grounded answer with a real reference for every module', async () => {
    for (const [query, expected] of probes) {
      const result = await ask(query);
      expect(result.meta.engine, query).toBe('curated');
      expect(result.sourceTag, query).not.toMatch(/Not covered/);
      /* Module 25 also has a dedicated curated shoulder-dystocia topic. */
      if (expected !== '25') expect(result.sourceTag, query).toMatch(new RegExp(`Module ${expected}`));
      expect(result.answer.length, query).toBeGreaterThan(600);
      expect(result.answer, query).not.toMatch(/[🎯🧠⚡🧬]/);
      expect(result.answer, query).not.toMatch(/Structure .*the examiner/i);
      expect(result.references.length, query).toBeGreaterThan(0);
    }
  }, 30000);
});

describe('on-device fallback vault stays accurate and honest', () => {
  const local = (query: string, mode: 'ask' | 'flashcards' = 'ask') =>
    resolveStudioAnswer({ query, mode, track: 'NEET_PG', attachment: null, attachmentText: null });

  const flatten = (answer: ReturnType<typeof resolveStudioAnswer>): string =>
    JSON.stringify(answer).toLowerCase();

  it('keeps the full FIGO 2023 subcategories including IVC', () => {
    const text = flatten(local('FIGO endometrial cancer staging summary'));
    for (const stage of ['ia1', 'ia2', 'ia3', 'ib', 'ic', 'iia', 'iib', 'iic', 'iiia1', 'iiib1', 'iiic1', 'iiic2', 'iva', 'ivb', 'ivc']) {
      expect(text, stage).toContain(stage);
    }
  });

  it('answers the new curated topics offline', () => {
    const torsion = flatten(local('What is the management of ovarian torsion?'));
    expect(torsion).toContain('detorsion');
    expect(torsion).toContain('laparoscop');
    const abortion = flatten(local('Dose of misoprostol for medical abortion'));
    expect(abortion).toContain('mifepristone');
    expect(abortion).toContain('800');
    expect(abortion).toContain('24–48');
    const amenorrhoea = flatten(local('Causes of secondary amenorrhoea'));
    expect(amenorrhoea).toContain('prolactin');
    expect(amenorrhoea).toContain('asherman');
    const apgar = flatten(local('Apgar score components'));
    expect(apgar).toContain('grimace');
    expect(apgar).toContain('respiration');
  });

  it('does not present a generic framework as an answer for uncovered topics', () => {
    const text = flatten(local('What is the treatment for Martian fever?'));
    expect(text).toContain('not covered');
    expect(text).not.toContain('structure');
    expect(text).not.toContain('curated vault · high-yield coverage');
  });

  it('does not treat endometrial hyperplasia as endometrial cancer staging', () => {
    const text = flatten(local('endometrial hyperplasia treatment'));
    expect(text).toContain('not covered');
  });
});

describe('honest fallback for questions outside the verified corpus', () => {
  it('never displays model-invented citations for an uncovered question', async () => {
    const payload = {
      answer: 'There is no recognised condition called Martian fever; assess for real causes of fever in pregnancy.',
      highYieldPearl: 'Martian fever is not a recognised diagnosis — evaluate real causes of fever.',
      followUpQuestions: ['What causes fever in pregnancy?', 'How do you assess maternal sepsis?', 'When do you start antibiotics?'],
      sourceTag: 'Grounded in general clinical principles',
      references: ['WHO Martian Fever Guideline 2025', 'Williams Obstetrics', 'FIGO guideline for Martian fever'],
    };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }), { status: 200 }),
    );

    const result = await ask('What is the treatment for Martian fever?');
    expect(result.references).toEqual([]);
  });

  it('does not fabricate a clinical answer when no source matches and live providers are unavailable', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'FREE_LIMIT' } }), { status: 402 }),
    );

    const result = await ask('What is the treatment for Martian fever?');
    /* Honest-fallback wording intentionally changed: a general question is
       never framed as "not covered"/rejected — the live model is unavailable
       and the OB-GYN vault doesn't cover it. */
    expect(result.answer.toLowerCase()).toContain('live model is unavailable');
    expect(result.answer.toLowerCase()).not.toContain('not covered');
    expect(result.meta.grounding).toBe('uncovered');
    expect(result.meta.fallbackReason).toBe('live-providers-unavailable');
    expect(result.answer).not.toMatch(/Structure .*the examiner/i);
    expect(result.answer).not.toMatch(/curated vault in this build/i);
    expect(result.references).toEqual([]);
  });
});
