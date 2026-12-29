import { describe, expect, it } from 'vitest';
import {
  buildObgynAssistBody,
  buildObgynAssistFormData,
  MAX_HISTORY_CHARS,
  MAX_HISTORY_TURNS,
  obgynAssistPayloadSchema,
  toObgynAssistMode,
  truncateHistoryForRequest,
  type ObgynAssistHistoryTurn,
} from './obgynAssist';

const turn = (role: 'user' | 'assistant', content: string): ObgynAssistHistoryTurn => ({ role, content });

describe('truncateHistoryForRequest', () => {
  it('keeps at most the last 6 turns', () => {
    const history = Array.from({ length: 10 }, (_, index) =>
      turn(index % 2 === 0 ? 'user' : 'assistant', `message ${index}`),
    );
    const truncated = truncateHistoryForRequest(history);
    expect(truncated).toHaveLength(MAX_HISTORY_TURNS);
    expect(truncated[0].content).toBe('message 4');
    expect(truncated[truncated.length - 1].content).toBe('message 9');
  });

  it('truncates each content to 2000 characters', () => {
    const truncated = truncateHistoryForRequest([turn('assistant', 'x'.repeat(5000))]);
    expect(truncated[0].content).toHaveLength(MAX_HISTORY_CHARS);
  });

  it('drops empty turns and preserves order for short histories', () => {
    const truncated = truncateHistoryForRequest([
      turn('user', 'Explain preeclampsia'),
      turn('assistant', '   '),
      turn('assistant', 'Preeclampsia is…'),
    ]);
    expect(truncated).toEqual([
      { role: 'user', content: 'Explain preeclampsia' },
      { role: 'assistant', content: 'Preeclampsia is…' },
    ]);
  });
});

describe('toObgynAssistMode', () => {
  it('maps every studio mode to the wire mode, including mcq', () => {
    expect(toObgynAssistMode('ask')).toBe('ask');
    expect(toObgynAssistMode('summarize')).toBe('summarize_pdf');
    expect(toObgynAssistMode('flashcards')).toBe('flashcards');
    expect(toObgynAssistMode('mcq')).toBe('mcq');
  });
});

describe('request bodies', () => {
  it('builds a JSON body with truncated history', () => {
    const body = buildObgynAssistBody({
      prompt: 'And the MgSO4 dose?',
      mode: 'mcq',
      track: 'NEET_PG',
      history: [turn('user', 'Explain eclampsia'), turn('assistant', 'y'.repeat(3000))],
    });
    expect(body).toMatchObject({ prompt: 'And the MgSO4 dose?', mode: 'mcq', track: 'NEET_PG' });
    const history = body.history as ObgynAssistHistoryTurn[];
    expect(history).toHaveLength(2);
    expect(history[1].content).toHaveLength(MAX_HISTORY_CHARS);
  });

  it('omits history and subject when absent', () => {
    const body = buildObgynAssistBody({ prompt: 'Hi', mode: 'ask', track: 'NEET_UG' });
    expect(body).not.toHaveProperty('history');
    expect(body).not.toHaveProperty('subject');
  });

  it('builds multipart with history as a JSON string', () => {
    const file = new File(['notes'], 'notes.txt', { type: 'text/plain' });
    const form = buildObgynAssistFormData({
      prompt: 'Summarise this',
      mode: 'summarize_pdf',
      track: 'NEET_UG',
      subject: 'Physiology',
      history: [turn('user', 'Earlier question')],
      file,
    });
    expect(form.get('prompt')).toBe('Summarise this');
    expect(form.get('mode')).toBe('summarize_pdf');
    expect(form.get('track')).toBe('NEET_UG');
    expect(form.get('subject')).toBe('Physiology');
    expect(JSON.parse(form.get('history') as string)).toEqual([
      { role: 'user', content: 'Earlier question' },
    ]);
    expect(form.get('file')).toBeInstanceOf(File);
  });
});

describe('obgynAssistPayloadSchema', () => {
  const base = {
    answer: 'Core answer',
    highYieldPearl: 'The pearl',
    followUpQuestions: ['Why?'],
    sourceTag: 'Williams 26e',
    references: ['ACOG PB 222'],
    meta: {
      engine: 'gemini',
      model: 'gemini-2.5-flash',
      track: 'PG',
      mode: 'mcq',
      document: null,
      durationMs: 4200,
      generatedAtISO: '2026-12-29T10:00:00.000Z',
    },
  };

  it('parses new meta fields (subject, grounding, fallbackReason, document pages/truncated)', () => {
    const parsed = obgynAssistPayloadSchema.parse({
      ...base,
      meta: {
        ...base.meta,
        document: { name: 'lecture.pdf', kind: 'pdf', characters: 12000, pages: 14, truncated: true },
        subject: 'Obstetrics & Gynaecology',
        grounding: 'document',
        fallbackReason: null,
      },
    });
    expect(parsed.meta.subject).toBe('Obstetrics & Gynaecology');
    expect(parsed.meta.grounding).toBe('document');
    expect(parsed.meta.fallbackReason).toBeNull();
    expect(parsed.meta.document?.pages).toBe(14);
    expect(parsed.meta.document?.truncated).toBe(true);
    expect(parsed.meta.mode).toBe('mcq');
  });

  it('parses an old payload without the new meta fields', () => {
    const parsed = obgynAssistPayloadSchema.parse({
      ...base,
      meta: { ...base.meta, mode: 'ask', document: { name: 'notes.txt', kind: 'text', characters: 800 } },
    });
    expect(parsed.meta.subject).toBeUndefined();
    expect(parsed.meta.grounding).toBeUndefined();
    expect(parsed.meta.fallbackReason).toBeUndefined();
    expect(parsed.meta.document?.pages).toBeUndefined();
  });

  it('parses a general small-talk reply with an empty pearl', () => {
    const parsed = obgynAssistPayloadSchema.parse({
      ...base,
      answer: 'Hey! Ask me a medical question.',
      highYieldPearl: '',
      references: [],
      meta: { ...base.meta, mode: 'ask', subject: 'General', grounding: 'general', fallbackReason: null },
    });
    expect(parsed.highYieldPearl).toBe('');
    expect(parsed.meta.grounding).toBe('general');
  });

  it('normalises NEET_* meta tracks and defaults missing references', () => {
    const { references: _references, ...withoutReferences } = base;
    const parsed = obgynAssistPayloadSchema.parse({
      ...withoutReferences,
      meta: { ...base.meta, track: 'NEET_UG' },
    });
    expect(parsed.meta.track).toBe('UG');
    expect(parsed.references).toEqual([]);
  });
});
