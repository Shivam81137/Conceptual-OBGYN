import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, KeyboardEvent, ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  Copy,
  CornerDownLeft,
  FileText,
  FileUp,
  ListChecks,
  Loader2,
  MessageCircle,
  Paperclip,
  Plus,
  RotateCcw,
  ShieldCheck,
  Square,
  Stethoscope,
  WifiOff,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useRecallStore, type SavedPearl } from '@/store/useRecallStore';
import { usePrefersReducedMotion } from '@/hooks/useEnvironment';
import { cn } from '@/lib/utils';
import {
  requestObgynAssist,
  toObgynAssistMode,
  truncateHistoryForRequest,
  type ObgynAssistHistoryTurn,
  type ObgynAssistPayload,
} from '@/api/obgynAssist';
import { StudioMarkdown } from '@/components/landing/StudioMarkdown';
import type { McqContext } from '@/lib/mcqContext';
import {
  resolveStudioAnswer,
  STUDIO_STARTER_PROMPTS,
  type AiStudioMode,
  type AnswerBlock,
  type AnswerFlashcardsBlock,
  type AnswerTableBlock,
  type AttachmentKind,
  type StudioAnswer,
  type StudioAttachment,
  type StudioQuery,
  type StudioTrack,
} from '@/data/content/obgynAiDemoContent';

/* ------------------------------------------------------------------ config */

interface ModeConfig {
  id: AiStudioMode;
  label: string;
  mobileLabel: string;
  icon: LucideIcon;
  placeholder: string;
  submitLabel: string;
}

const STUDIO_MODES: readonly ModeConfig[] = [
  {
    id: 'ask',
    label: 'Ask a doubt',
    mobileLabel: 'Ask',
    icon: MessageCircle,
    placeholder: 'Ask a medical question — e.g. “MgSO4 regimen in eclampsia” or “Explain the cardiac cycle”',
    submitLabel: 'Ask',
  },
  {
    id: 'summarize',
    label: 'Summarise PDF / notes',
    mobileLabel: 'Summarise',
    icon: FileText,
    placeholder: 'Attach a lecture PDF or .txt notes, then ask for the high-yield summary',
    submitLabel: 'Summarise',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    mobileLabel: 'Flashcards',
    icon: Zap,
    placeholder: 'Enter a topic — e.g. “Postpartum haemorrhage” — to get exam-ready flashcards',
    submitLabel: 'Generate flashcards',
  },
  {
    id: 'mcq',
    label: 'MCQs',
    mobileLabel: 'MCQs',
    icon: ListChecks,
    placeholder: 'Topic for MCQs — e.g. 10 NEET-PG MCQs on preeclampsia',
    submitLabel: 'Generate MCQs',
  },
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_QUERY_CHARS = 2000;

const TRACK_OPTIONS: readonly { id: StudioTrack; label: string; hint: string }[] = [
  { id: 'NEET_UG', label: 'UG', hint: 'MBBS depth' },
  { id: 'NEET_PG', label: 'PG', hint: 'NEET-PG / PG depth' },
];

const DISCLAIMER =
  'For exam revision only — AI can make mistakes. Verify every dose, cut-off and guideline against the current primary source before clinical use. In an emergency, seek urgent medical care.';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b08d4f]/70 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#141b34]';

/** Browser connectivity — drives the online / offline-vault status chip. */
function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const update = (): void => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

const ATTACHMENT_BADGES: Record<AttachmentKind, { label: string; className: string }> = {
  pdf: { label: 'PDF', className: 'bg-[#7f1d2d]' },
  image: { label: 'IMG', className: 'bg-[#2e3a63]' },
  text: { label: 'TXT', className: 'bg-[#14532d]' },
};

/** Human label for whichever engine answered — one neutral style for all. */
const ENGINE_LABELS: Record<string, string> = {
  omniroute: 'OmniRoute',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
  groq: 'Groq',
  pollinations: 'Open-source model',
  curated: 'Curated vault',
};
const engineLabelFor = (engine: string): string => ENGINE_LABELS[engine] ?? engine;

/** What one assistant turn is showing. */
type StudioResult =
  | { source: 'api'; payload: ObgynAssistPayload }
  | { source: 'local'; answer: StudioAnswer; /** Why the live engine was not used (shown to the student). */ fallbackReason?: string }
  | { source: 'recall'; pearl: SavedPearl }
  | { source: 'error'; message: string };

interface ConversationTurn {
  id: number;
  request: StudioQuery;
  /** Structured MCQ context sent with this turn (kept for Retry/history). */
  mcqContext: McqContext | null;
  /** Document sent with this turn, kept only so Retry can resend it. */
  file: File | null;
  /** Null while the answer is being prepared. */
  result: StudioResult | null;
}

/* ---------------------------------------------------------------- helpers */

const resolveAttachmentKind = (file: File): AttachmentKind => {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/.test(name)) return 'image';
  return 'text';
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatSavedAt = (iso: string): string => {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return 'recently';
  return new Date(parsed).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const formatGeneratedAt = (iso: string): string => {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return 'just now';
  return new Date(parsed).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the textarea fallback */
  }
  try {
    const scratch = document.createElement('textarea');
    scratch.value = text;
    scratch.style.position = 'fixed';
    scratch.style.opacity = '0';
    document.body.appendChild(scratch);
    scratch.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(scratch);
    return copied;
  } catch {
    return false;
  }
}

/** Depth label for a track, from the request or from response meta. */
const trackDepthLabel = (track: StudioTrack | 'UG' | 'PG'): string =>
  track === 'NEET_UG' || track === 'UG' ? 'UG · MBBS depth' : 'PG · NEET-PG / PG depth';

const modeLabelFor = (mode: AiStudioMode): string =>
  STUDIO_MODES.find((entry) => entry.id === mode)?.label ?? 'Ask a doubt';

/** Human grounding label for the provenance chip. */
const groundingLabelFor = (payload: ObgynAssistPayload): string => {
  switch (payload.meta.grounding) {
    case 'module':
      return 'Grounded in OB-GYN module';
    case 'vault':
      return 'Curated vault (offline)';
    case 'document':
      return 'From your document';
    case 'live-grounded':
      return 'Live model · grounded';
    case 'live-ungrounded':
      return 'Live model';
    case 'general':
      return 'General reply';
    case 'uncovered':
      return 'Live model unavailable';
    default:
      return payload.meta.engine === 'curated' ? 'Curated vault (offline)' : 'Live model';
  }
};

/** Attachment-only requests still need a prompt for the API. */
const buildApiPrompt = (request: StudioQuery): string => {
  if (request.query) return request.query;
  const name = request.attachment?.name;
  if (request.mode === 'flashcards') {
    return name ? `Generate rapid-fire flashcards from "${name}".` : 'Generate rapid-fire flashcards from the attached notes.';
  }
  if (request.mode === 'mcq') {
    return name ? `Generate MCQs with explanations from "${name}".` : 'Generate MCQs with explanations from the attached notes.';
  }
  return name ? `Summarize the attached document "${name}".` : 'Summarize the attached document.';
};

const answerToPlainText = (request: StudioQuery, answer: StudioAnswer): string => {
  const lines: string[] = [`Clinical AI Studio · ${trackDepthLabel(request.track)} · ${modeLabelFor(request.mode)}`];
  if (request.query) lines.push(`Q: ${request.query}`);
  if (request.attachment) lines.push(`Source: ${request.attachment.name}`);
  lines.push('', `High-Yield Pearl: ${answer.pearl}`, '');
  for (const block of answer.blocks) {
    lines.push(`— ${block.title} —`);
    switch (block.kind) {
      case 'bullets':
        for (const item of block.items) lines.push(`• ${item}`);
        break;
      case 'steps':
        block.items.forEach((item, index) => lines.push(`${index + 1}. ${item}`));
        break;
      case 'table':
        lines.push(block.columns.join(' | '));
        for (const row of block.rows) lines.push(row.join(' | '));
        break;
      case 'flashcards':
        block.items.forEach((card, index) => lines.push(`Q${index + 1}. ${card.q}`, `A${index + 1}. ${card.a}`));
        break;
    }
    lines.push('');
  }
  lines.push(`Sources: ${answer.sources.join(' · ')}`, '', DISCLAIMER);
  return lines.join('\n');
};

/**
 * Live answers often repeat the pearl as a block before the core section, but
 * the card already shows it in the banner. Drop the repeat so nothing is read
 * twice — the core concept stays untouched.
 */
const stripRepeatedPearl = (markdown: string): string => {
  const match = markdown.match(/(\*\*)?(🧠|Core Clinical Concept)/);
  if (!match || match.index === undefined || match.index === 0) return markdown;
  const head = markdown.slice(0, match.index);
  if (!/pearl|🎯/i.test(head)) return markdown;
  return markdown.slice(match.index).trimStart();
};

const apiPayloadToPlainText = (request: StudioQuery, payload: ObgynAssistPayload, mcqContext?: McqContext | null): string => {
  const lines: string[] = [
    `Clinical AI Studio · ${payload.meta.subject ? `${payload.meta.subject} · ` : ''}${trackDepthLabel(payload.meta.track)} · ${modeLabelFor(request.mode)}`,
  ];
  if (request.query) lines.push(`Q: ${request.query}`);
  if (mcqContext) {
    mcqContext.options.forEach((option, index) => {
      const marker =
        index === mcqContext.correctIndex ? ' (correct)' : index === mcqContext.chosenIndex ? ' (your answer)' : '';
      lines.push(`${String.fromCharCode(65 + index)}. ${option}${marker}`);
    });
  }
  if (payload.meta.document) lines.push(`Source: ${payload.meta.document.name}`);
  if (payload.highYieldPearl.trim().length > 0) lines.push('', `High-Yield Pearl: ${payload.highYieldPearl}`);
  lines.push('', stripRepeatedPearl(payload.answer), '');
  lines.push(`Sources: ${payload.sourceTag}`);
  if (payload.references.length > 0) {
    lines.push('References:');
    payload.references.forEach((reference) => lines.push(`• ${reference}`));
  }
  lines.push('', DISCLAIMER);
  lines.push(
    `Generated by: ${engineLabelFor(payload.meta.engine)}${payload.meta.model ? ` (${payload.meta.model})` : ''} · ${groundingLabelFor(payload)}`,
  );
  return lines.join('\n');
};

const recallPearlToPlainText = (pearl: SavedPearl): string => {
  const lines: string[] = [`Clinical AI Studio · ${trackDepthLabel(pearl.track)} · Saved pearl`, ''];
  if (pearl.query) lines.push(`Q: ${pearl.query}`, '');
  lines.push(`High-Yield Pearl: ${pearl.text}`);
  if (pearl.sourceTag) lines.push('', `Sources: ${pearl.sourceTag}`);
  lines.push('', DISCLAIMER);
  return lines.join('\n');
};

/** Assistant-side text of a completed turn, for conversation history. */
const turnAssistantText = (turn: ConversationTurn): string | null => {
  if (!turn.result) return null;
  switch (turn.result.source) {
    case 'api':
      return stripRepeatedPearl(turn.result.payload.answer);
    case 'local':
      return answerToPlainText(turn.request, turn.result.answer);
    case 'recall':
      return turn.result.pearl.text;
    case 'error':
      return null;
  }
};

/** User-side history text; MCQ turns keep their options for follow-ups. */
const historyUserText = (turn: ConversationTurn): string => {
  const prompt = buildApiPrompt(turn.request);
  if (!turn.mcqContext) return prompt;
  const options = turn.mcqContext.options
    .map((option, index) => `${String.fromCharCode(65 + index)}. ${option}`)
    .join(' · ');
  return `${prompt}\nOptions: ${options}`;
};

/** Prior turns → wire history (truncation happens in the API helper). */
const historyFromTurns = (turns: readonly ConversationTurn[]): ObgynAssistHistoryTurn[] => {
  const history: ObgynAssistHistoryTurn[] = [];
  for (const turn of turns) {
    const assistant = turnAssistantText(turn);
    if (assistant === null) continue;
    if (!turn.request.query && !turn.request.attachment) continue;
    history.push({ role: 'user', content: historyUserText(turn) });
    history.push({ role: 'assistant', content: assistant });
  }
  return truncateHistoryForRequest(history);
};

/** The pearl a turn would save to the vault, if it has one. */
const pearlOfTurn = (turn: ConversationTurn): { text: string; sourceTag: string | null } | null => {
  if (!turn.result) return null;
  switch (turn.result.source) {
    case 'api':
      /* Small-talk/clarification replies carry an empty pearl — no banner,
         nothing to save to the vault. */
      return turn.result.payload.highYieldPearl.trim().length > 0
        ? { text: turn.result.payload.highYieldPearl, sourceTag: turn.result.payload.sourceTag }
        : null;
    case 'local':
      return { text: turn.result.answer.pearl, sourceTag: turn.result.answer.sources[0] ?? null };
    case 'recall':
      return { text: turn.result.pearl.text, sourceTag: turn.result.pearl.sourceTag };
    case 'error':
      return null;
  }
};

/* ------------------------------------------------------- answer rendering */

function BlockTitle({ children }: { children: ReactNode }): JSX.Element {
  return <h4 className="mb-2 text-[13px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">{children}</h4>;
}

function AnswerTable({ block }: { block: AnswerTableBlock }): JSX.Element {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-900/[0.08] dark:border-white/10">
      <table className="w-full min-w-[560px] border-collapse text-left text-[12.5px]">
        <thead>
          <tr className="border-b border-slate-200 dark:border-white/10">
            {block.columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="whitespace-nowrap px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cn(
                    'px-3 py-2.5 align-top leading-relaxed',
                    cellIndex === 0 ? 'font-semibold text-slate-800 dark:text-slate-100' : 'text-slate-700 dark:text-slate-300',
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AnswerFlashcards({ block }: { block: AnswerFlashcardsBlock }): JSX.Element {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {block.items.map((card, index) => (
        <div
          key={card.q}
          className="rounded-xl border border-slate-900/[0.08] p-3.5 dark:border-white/10 dark:bg-white/[0.03]"
        >
          <div className="flex items-start gap-2">
            <span className="mt-0.5 grid h-5 min-w-[26px] shrink-0 place-items-center rounded-md bg-[#141b34] px-1 font-mono text-[9px] font-bold text-[#f8f7f2] dark:bg-[#2e3a63]">
              Q{index + 1}
            </span>
            <p className="text-[12.5px] font-semibold leading-snug text-slate-800 dark:text-slate-100">{card.q}</p>
          </div>
          <div className="mt-2 flex items-start gap-2 border-t border-dashed border-slate-200 pt-2 dark:border-white/10">
            <span className="mt-0.5 grid h-5 min-w-[26px] shrink-0 place-items-center rounded-md bg-[#faf3e0] px-1 font-mono text-[9px] font-bold text-[#8a6d35] dark:bg-[#b08d4f]/15 dark:text-[#d6bc8a]">
              A{index + 1}
            </span>
            <p className="text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-300">{card.a}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function AnswerBlockView({ block }: { block: AnswerBlock }): JSX.Element {
  switch (block.kind) {
    case 'bullets':
      return (
        <div>
          <BlockTitle>{block.title}</BlockTitle>
          <ul className="space-y-2">
            {block.items.map((item) => (
              <li key={item} className="flex gap-2.5 text-[13.5px] leading-[1.7] text-slate-700 dark:text-slate-200">
                <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#b08d4f]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'steps':
      return (
        <div>
          <BlockTitle>{block.title}</BlockTitle>
          <ol className="space-y-2.5">
            {block.items.map((item, index) => (
              <li key={item} className="flex gap-2.5 text-[13.5px] leading-[1.7] text-slate-700 dark:text-slate-200">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#141b34] font-mono text-[10px] font-bold text-[#f8f7f2] dark:bg-[#2e3a63]">
                  {index + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </div>
      );
    case 'table':
      return (
        <div>
          <BlockTitle>{block.title}</BlockTitle>
          <AnswerTable block={block} />
        </div>
      );
    case 'flashcards':
      return (
        <div>
          <BlockTitle>{block.title}</BlockTitle>
          <AnswerFlashcards block={block} />
        </div>
      );
  }
}

/* --------------------------------------------------------- composing status */

const THINKING_STAGES: readonly { afterSeconds: number; text: string }[] = [
  { afterSeconds: 0, text: 'Thinking through the guidelines…' },
  { afterSeconds: 6, text: 'Checking doses, cut-offs and staging…' },
  { afterSeconds: 15, text: 'Structuring the answer for revision…' },
  { afterSeconds: 30, text: 'Still working — a live model can take a while…' },
];

/** Honest loading status: staged text + elapsed time, no fake streaming. */
function ThinkingPanel({ onStop }: { onStop: () => void }): JSX.Element {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const stage = [...THINKING_STAGES].reverse().find((entry) => elapsed >= entry.afterSeconds) ?? THINKING_STAGES[0];

  return (
    <div className="py-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div role="status" aria-live="polite" className="flex min-w-0 items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#8a6d35] dark:text-[#d6bc8a]" strokeWidth={2} aria-hidden="true" />
          <p className="text-[12.5px] text-slate-600 dark:text-slate-300">
            {stage.text} <span className="tabular-nums text-slate-500 dark:text-slate-400">({elapsed}s)</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onStop}
          className={cn(
            'inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
            FOCUS_RING,
          )}
        >
          <Square className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
          Stop
        </button>
      </div>
      {/* Quiet skeleton — the answer is not streaming, this only marks space. */}
      <div aria-hidden="true" className="mt-2 space-y-2">
        <div className="h-2.5 w-11/12 animate-pulse rounded-full bg-slate-900/[0.06] dark:bg-white/[0.07]" />
        <div className="h-2.5 w-3/5 animate-pulse rounded-full bg-slate-900/[0.06] dark:bg-white/[0.07]" />
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- answer panel */

/** Renders `**bold**` spans from model output without a markdown parser. */
function renderInlineBold(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={index} className="font-semibold text-slate-900 dark:text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

function PearlBanner({ text, label = 'Exam pearl' }: { text: string; label?: string }): JSX.Element {
  return (
    <div role="note" className="ai-pearl mt-4 py-0.5 pl-3.5 pr-1">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8a6d35] dark:text-[#d6bc8a]">
        {label}
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-800 dark:text-slate-100">
        {renderInlineBold(text)}
      </p>
    </div>
  );
}

function FollowUpChips({
  questions,
  onPick,
}: {
  questions: readonly string[];
  onPick: (question: string) => void;
}): JSX.Element | null {
  if (questions.length === 0) return null;
  return (
    <div className="mt-5">
      <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
        Follow up
      </span>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {questions.map((question) => (
          <button
            key={question}
            type="button"
            onClick={() => onPick(question)}
            className={cn(
              'ai-chip group flex min-h-[40px] w-full touch-manipulation items-center gap-1.5 rounded-full px-3 py-2 text-left text-[12px] font-medium transition-colors sm:w-auto',
              FOCUS_RING,
            )}
          >
            <span className="line-clamp-2 min-w-0 flex-1 sm:line-clamp-1 sm:flex-none">{question}</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-y-px group-hover:translate-x-px motion-reduce:transition-none"
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </div>
  );
}

/** Fallback honesty banner: why this is not a live answer, plus Retry. */
function FallbackBanner({
  headline,
  detail,
  onRetry,
}: {
  headline: string;
  detail?: string | null;
  onRetry?: () => void;
}): JSX.Element {
  return (
    <div
      role="note"
      className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-l-2 border-amber-500/70 py-0.5 pl-3.5 pr-1 dark:border-amber-300/50"
    >
      <p className="min-w-0 flex-1 text-[12.5px] font-medium leading-relaxed text-amber-900 dark:text-amber-100">
        {headline}
        {detail ? <span className="block text-[11.5px] font-normal text-amber-800 dark:text-amber-200">{detail}</span> : null}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className={cn(
            'inline-flex min-h-[40px] shrink-0 touch-manipulation items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold text-amber-900 underline decoration-amber-600/50 underline-offset-4 transition-colors hover:decoration-amber-700 dark:text-amber-100',
            FOCUS_RING,
          )}
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}

const QUIET_ACTION_CLASS =
  'inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white';

interface TurnPanelProps {
  turn: ConversationTurn;
  isLatest: boolean;
  expanded: boolean;
  copied: boolean;
  copyFailed: boolean;
  saved: boolean;
  onToggleExpand: () => void;
  onCopy: () => void;
  onToggleSave: () => void;
  onFollowUp: (question: string, mode: AiStudioMode) => void;
  onRetry: () => void;
  onStop: () => void;
}

function TurnPanel({
  turn,
  isLatest,
  expanded,
  copied,
  copyFailed,
  saved,
  onToggleExpand,
  onCopy,
  onToggleSave,
  onFollowUp,
  onRetry,
  onStop,
}: TurnPanelProps): JSX.Element {
  const { request, result } = turn;
  const userText = request.query || (request.attachment ? `Attached: ${request.attachment.name}` : '');
  const pearl = pearlOfTurn(turn);

  return (
    <div className="space-y-3">
      {/* User bubble — soft tint, never a heavy block */}
      {userText ? (
        <div className="flex justify-end">
          <div className="ai-user-bubble max-w-[88%] rounded-2xl rounded-br-md px-3.5 py-2.5 sm:max-w-[72%]">
            <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">{userText}</p>
            {turn.mcqContext ? (
              <ul aria-label="MCQ options" className="mt-2 space-y-1 border-t border-slate-900/[0.07] pt-2 dark:border-white/10">
                {turn.mcqContext.options.map((option, index) => {
                  const isCorrect = index === turn.mcqContext?.correctIndex;
                  const isChosen = index === turn.mcqContext?.chosenIndex;
                  return (
                    <li key={index} className="flex items-start gap-1.5 text-[12px] leading-snug">
                      <span aria-hidden="true" className="font-semibold text-slate-500 dark:text-slate-400">
                        {String.fromCharCode(65 + index)}.
                      </span>
                      <span className={cn('min-w-0 break-words', isCorrect ? 'font-semibold' : 'text-slate-600 dark:text-slate-300')}>
                        {option}
                        {isCorrect ? <span className="font-medium text-emerald-700 dark:text-emerald-300"> · correct</span> : null}
                        {isChosen && !isCorrect ? <span className="font-medium text-rose-700 dark:text-rose-300"> · your answer</span> : null}
                        {isChosen && isCorrect ? <span className="font-medium text-emerald-700 dark:text-emerald-300"> · your answer</span> : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {request.attachment && request.query ? (
              <p className="mt-1.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{request.attachment.name}</p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Assistant answer — unboxed, typography carries it */}
      <div aria-live={isLatest ? 'polite' : undefined} className="min-w-0 px-0.5">
        {result === null ? (
          <ThinkingPanel onStop={onStop} />
        ) : result.source === 'error' ? (
          <div role="alert">
            <p className="flex items-start gap-2 text-[13px] font-medium leading-relaxed text-slate-800 dark:text-slate-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" strokeWidth={2} aria-hidden="true" />
              {result.message}
            </p>
            {isLatest ? (
              <button
                type="button"
                onClick={onRetry}
                className={cn(
                  'mt-3 inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-full bg-[#141b34] px-4 text-[12px] font-semibold text-[#f8f7f2] transition-colors hover:bg-[#2e3a63] dark:bg-[#d6bc8a] dark:text-[#141b34] dark:hover:bg-[#e3cf9f]',
                  FOCUS_RING,
                )}
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Retry
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Meta — one quiet line, not a row of pills */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                {result.source === 'api' && result.payload.meta.subject ? (
                  <>
                    <span className="font-semibold text-[#8a6d35] dark:text-[#d6bc8a]">{result.payload.meta.subject}</span>
                    <span aria-hidden="true"> · </span>
                  </>
                ) : null}
                {trackDepthLabel(result.source === 'api' ? result.payload.meta.track : request.track)}
                <span aria-hidden="true"> · </span>
                {result.source === 'recall'
                  ? 'Saved pearl'
                  : result.source === 'api'
                    ? groundingLabelFor(result.payload)
                    : 'Curated vault (offline)'}
                {turn.mcqContext?.moduleTitle ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    {turn.mcqContext.moduleTitle}
                  </>
                ) : null}
              </p>
              {!isLatest ? (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={onToggleExpand}
                  className={cn(QUIET_ACTION_CLASS, 'ml-auto', FOCUS_RING)}
                >
                  {expanded ? 'Collapse' : 'Show full answer'}
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 transition-transform motion-reduce:transition-none', expanded && 'rotate-180')}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </button>
              ) : null}
            </div>

            {/* Fallback honesty */}
            {result.source === 'local' && result.fallbackReason ? (
              <FallbackBanner
                headline={
                  result.answer.covered === false
                    ? 'Live AI unavailable — this topic is not covered by the offline OB-GYN library. Reconnect or retry for a full medical answer.'
                    : 'Live AI unavailable — showing curated offline answer.'
                }
                detail={result.fallbackReason}
                onRetry={isLatest ? onRetry : undefined}
              />
            ) : null}
            {result.source === 'api' && result.payload.meta.fallbackReason ? (
              <FallbackBanner
                headline="Live model unavailable — showing fallback answer."
                detail={result.payload.meta.fallbackReason}
                onRetry={isLatest ? onRetry : undefined}
              />
            ) : null}

            {pearl ? (
              <PearlBanner
                text={pearl.text}
                label={result.source === 'recall' ? 'Saved in Offline Vault' : 'Exam pearl'}
              />
            ) : null}

            {expanded ? (
              <>
                {result.source === 'api' ? (
                  <>
                    <div className="mt-4">
                      <StudioMarkdown markdown={stripRepeatedPearl(result.payload.answer)} />
                    </div>
                  </>
                ) : result.source === 'local' ? (
                  <div className="mt-4 space-y-6">
                    {result.answer.blocks.map((block, index) => (
                      <AnswerBlockView key={index} block={block} />
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-[11.5px] text-slate-600 dark:text-slate-300">
                    Saved {formatSavedAt(result.pearl.savedAtISO)}
                    {result.pearl.sourceTag ? ` · ${result.pearl.sourceTag}` : ''}
                  </p>
                )}

                {/* Provenance — one quiet line */}
                <p className="mt-5 border-t border-slate-900/[0.06] pt-3 text-[11px] leading-relaxed text-slate-600 dark:border-white/[0.08] dark:text-slate-400">
                  <span className="font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">Sources</span>
                  {' · '}
                  {result.source === 'api' ? (
                    <>
                      {result.payload.sourceTag}
                      {' · '}
                      {engineLabelFor(result.payload.meta.engine)}
                      {result.payload.meta.model ? ` · ${result.payload.meta.model}` : ''} ·{' '}
                      {(result.payload.meta.durationMs / 1000).toFixed(1)}s ·{' '}
                      {formatGeneratedAt(result.payload.meta.generatedAtISO)}
                      {result.payload.meta.document ? (
                        <>
                          {' · '}
                          {result.payload.meta.document.name}
                          {result.payload.meta.document.pages ? ` · ${result.payload.meta.document.pages} pages` : ''} ·{' '}
                          {result.payload.meta.document.characters.toLocaleString()} characters parsed
                          {result.payload.meta.document.truncated
                            ? ' · document was truncated — only part of it was read'
                            : ''}
                        </>
                      ) : null}
                    </>
                  ) : result.source === 'local' ? (
                    result.answer.sources.join(' · ')
                  ) : (
                    (result.pearl.sourceTag ?? 'Offline vault')
                  )}
                </p>
              </>
            ) : null}

            {/* Actions: save / copy per turn */}
            <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-0">
              <button
                type="button"
                aria-pressed={saved}
                onClick={onToggleSave}
                className={cn(QUIET_ACTION_CLASS, saved && 'text-[#8a6d35] dark:text-[#d6bc8a]', FOCUS_RING)}
              >
                {saved ? (
                  <BookmarkCheck className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                )}
                {saved ? 'Saved' : 'Save pearl'}
              </button>
              <button type="button" onClick={onCopy} className={cn(QUIET_ACTION_CLASS, FOCUS_RING)}>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" strokeWidth={2.2} aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <span aria-live="polite" className="text-[11.5px] font-medium text-slate-600 dark:text-slate-300">
                {copied ? 'Answer copied to clipboard.' : copyFailed ? 'Copy failed — select the text manually.' : ''}
              </span>
            </div>

            {/* Follow-ups + quick actions on the latest answer */}
            {isLatest && expanded ? (
              <>
                {result.source === 'api' ? (
                  <FollowUpChips questions={result.payload.followUpQuestions} onPick={(q) => onFollowUp(q, 'ask')} />
                ) : null}
                {/* Quick actions act on a clinical answer — hide them on
                    small-talk/clarification ("general") replies. */}
                {result.source === 'api' && result.payload.meta.grounding === 'general' ? null : (
                <div className="mt-1 flex flex-wrap items-center gap-x-1">
                  <button
                    type="button"
                    onClick={() => onFollowUp('Explain that more simply, step by step.', 'ask')}
                    className={cn(QUIET_ACTION_CLASS, FOCUS_RING)}
                  >
                    Explain simpler
                  </button>
                  <button
                    type="button"
                    onClick={() => onFollowUp('Convert the previous answer into exam flashcards.', 'flashcards')}
                    className={cn(QUIET_ACTION_CLASS, FOCUS_RING)}
                  >
                    Convert to flashcards
                  </button>
                  <button
                    type="button"
                    onClick={() => onFollowUp('Generate MCQs with explanations from the previous answer.', 'mcq')}
                    className={cn(QUIET_ACTION_CLASS, FOCUS_RING)}
                  >
                    Generate MCQs on this
                  </button>
                  {result.source === 'recall' && result.pearl.query ? (
                    <button
                      type="button"
                      onClick={() => onFollowUp(result.pearl.query, 'ask')}
                      className={cn(QUIET_ACTION_CLASS, 'font-semibold', FOCUS_RING)}
                    >
                      Ask the full question
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                )}
                {/* Disclaimer lives once, under the composer. */}
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- card */

/**
 * ObgynAiStudioCard — Clinical AI Studio.
 * ---------------------------------------------------------------------------
 * Advanced medical-education assistant for MBBS / NEET-PG / INI-CET / MD-MS:
 * ask doubts across subjects, summarise PDF/notes, generate flashcards and
 * MCQs, in a session-only conversation (history is sent with follow-ups but
 * never persisted). Answers come from POST /api/v1/ai/obgyn-assist; when the
 * live model is unreachable the curated offline OB-GYN vault answers instead,
 * with the fallback stated plainly. No streaming — loading is an honest
 * staged status with a Stop button.
 */
export function ObgynAiStudioCard({ className }: { className?: string }): JSX.Element {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const fileInputId = `ai-file-${uid}`;
  const panelId = `ai-panel-${uid}`;
  const tabIdFor = (id: AiStudioMode): string => `ai-tab-${uid}-${id}`;

  const spotlightTrack = useAppStore((state) => state.spotlightTrack);
  const spotlightNonce = useAppStore((state) => state.spotlightNonce);
  const revealPearl = useRecallStore((state) => state.revealPearl);
  const setRevealPearl = useRecallStore((state) => state.setRevealPearl);
  const savedPearls = useRecallStore((state) => state.pearls);
  const savePearl = useRecallStore((state) => state.savePearl);
  const removePearl = useRecallStore((state) => state.removePearl);
  const aiPrefill = useAppStore((state) => state.aiPrefill);
  const consumeAiPrefill = useAppStore((state) => state.consumeAiPrefill);
  const reduceMotion = usePrefersReducedMotion();
  const online = useOnline();

  const [mode, setMode] = useState<AiStudioMode>('ask');
  const [track, setTrack] = useState<StudioTrack>(spotlightTrack ?? 'NEET_UG');
  const [query, setQuery] = useState('');
  const [attachment, setAttachment] = useState<StudioAttachment | null>(null);
  const [attachmentText, setAttachmentText] = useState<string | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [summarizeHint, setSummarizeHint] = useState(false);
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [expandedTurnIds, setExpandedTurnIds] = useState<ReadonlySet<number>>(new Set());
  const [copiedTurnId, setCopiedTurnId] = useState<number | null>(null);
  /** MCQ context handed off from a drill, sent with the next Ask then cleared. */
  const [pendingMcqContext, setPendingMcqContext] = useState<McqContext | null>(null);
  const [copyFailedTurnId, setCopyFailedTurnId] = useState<number | null>(null);

  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentFileRef = useRef<File | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const turnSeqRef = useRef(0);

  const isThinking = turns.some((turn) => turn.result === null);
  /* Short prompts are valid: greetings ("hi") get a friendly reply and
     acronym topics ("PPH") are real questions — the API intent gate routes. */
  const canSubmit = (query.trim().length >= 1 || attachment !== null) && !isThinking;
  const activeMode = STUDIO_MODES.find((entry) => entry.id === mode) ?? STUDIO_MODES[0];
  const starterPrompts = STUDIO_STARTER_PROMPTS.filter((prompt) => prompt.mode === mode);

  /* The portal spotlight steers the studio's depth (portal → AI only); the
     nonce re-announces repeat clicks on the already-spotlit portal. */
  useEffect(() => {
    if (spotlightTrack) setTrack(spotlightTrack);
  }, [spotlightTrack, spotlightNonce]);

  /* “Ask AI Why” from the Revision Studio hands the question over here: fill
     the composer, surface the card and focus the input without auto-running. */
  useEffect(() => {
    if (!aiPrefill) return undefined;
    setMode('ask');
    setTrack(aiPrefill.track);
    setQuery(aiPrefill.query);
    setPendingMcqContext(aiPrefill.mcqContext ?? null);
    const timer = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      textareaRef.current?.focus({ preventScroll: true });
      consumeAiPrefill();
    }, reduceMotion ? 60 : 220);
    return () => window.clearTimeout(timer);
  }, [aiPrefill, consumeAiPrefill, reduceMotion]);

  /* A pearl handed over from the ⌘K palette opens as a conversation turn. */
  useEffect(() => {
    if (!revealPearl) return;
    setTrack(revealPearl.track);
    turnSeqRef.current += 1;
    const id = turnSeqRef.current;
    setTurns([
      {
        id,
        request: { query: revealPearl.query, mode: 'ask', track: revealPearl.track, attachment: null, attachmentText: null },
        mcqContext: null,
        file: null,
        result: { source: 'recall', pearl: revealPearl },
      },
    ]);
    setExpandedTurnIds(new Set([id]));
    setRevealPearl(null);
  }, [revealPearl, setRevealPearl]);

  /* Cancel any in-flight request when the card unmounts. */
  useEffect(
    () => () => {
      runIdRef.current += 1;
      abortRef.current?.abort();
    },
    [],
  );

  /* Auto-expanding input. */
  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 152)}px`;
  }, [query]);

  /* The transient dropzone highlight after picking Summarise mode. */
  useEffect(() => {
    if (!summarizeHint) return undefined;
    const timer = window.setTimeout(() => setSummarizeHint(false), 2600);
    return () => window.clearTimeout(timer);
  }, [summarizeHint]);

  /* Keep the newest turn in view inside the transcript's own scroll area. */
  useEffect(() => {
    const element = transcriptRef.current;
    if (!element || turns.length === 0) return;
    element.scrollTo({ top: element.scrollHeight, behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [turns, reduceMotion]);

  const clearAttachment = (): void => {
    setAttachment(null);
    setAttachmentText(null);
    attachmentFileRef.current = null;
  };

  const executeTurn = async (
    turnId: number,
    request: StudioQuery,
    file: File | null,
    history: ObgynAssistHistoryTurn[],
    runId: number,
    signal: AbortSignal,
    mcqContext: McqContext | null = null,
  ): Promise<void> => {
    const apiEligible = request.query.length > 0 || file !== null;
    let outcome: StudioResult;

    if (apiEligible) {
      try {
        const payload = await requestObgynAssist({
          prompt: buildApiPrompt(request),
          mode: toObgynAssistMode(request.mode),
          track: request.track,
          history,
          mcqContext,
          file,
          signal,
        });
        outcome = { source: 'api', payload };
      } catch (error) {
        if (runId !== runIdRef.current) return;
        if (signal.aborted) {
          outcome = { source: 'error', message: 'Request stopped. Retry when you are ready.' };
        } else {
          /* The visible prompt is concise; give the offline resolver the
             module + correct option so vault matching keeps its signal. */
          const local = resolveStudioAnswer(
            mcqContext
              ? {
                  ...request,
                  query: `${mcqContext.moduleTitle ?? ''} ${mcqContext.question} ${
                    mcqContext.correctIndex != null ? mcqContext.options[mcqContext.correctIndex] : ''
                  }`.trim(),
                }
              : request,
          );
          const offline = typeof navigator !== 'undefined' && !navigator.onLine;
          const status = (error as { status?: number }).status;
          const reason = offline
            ? 'You appear to be offline.'
            : status === 429
              ? 'The live AI is busy (rate limit) — try again in a minute.'
              : 'The live AI could not be reached.';
          if (file && local.covered === false) {
            /* No honest local answer for an unparsed document: error + Retry. */
            outcome = {
              source: 'error',
              message: `Live AI unavailable — ${reason.charAt(0).toLowerCase()}${reason.slice(1)} Your document cannot be parsed offline, so no summary was generated.`,
            };
          } else {
            outcome = { source: 'local', answer: local, fallbackReason: reason };
          }
        }
      }
    } else {
      outcome = { source: 'local', answer: resolveStudioAnswer(request) };
    }

    if (runId !== runIdRef.current) return;
    setTurns((prev) => prev.map((turn) => (turn.id === turnId ? { ...turn, result: outcome } : turn)));
    /* The attachment belongs to the turn it was sent with: clear it after a
       successful send so follow-ups never silently resend the document. */
    if (outcome.source !== 'error' && request.attachment) clearAttachment();
  };

  /** Append a turn and run it, with history from the turns before it. */
  const runRequest = (request: StudioQuery, file: File | null, priorTurns: readonly ConversationTurn[], mcqContext: McqContext | null = null): void => {
    turnSeqRef.current += 1;
    const turnId = turnSeqRef.current;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setTurns((prev) => [...prev.filter((turn) => turn.result !== null), { id: turnId, request, mcqContext, file, result: null }]);
    setExpandedTurnIds(new Set([turnId]));
    setCopiedTurnId(null);
    setCopyFailedTurnId(null);
    void executeTurn(turnId, request, file, historyFromTurns(priorTurns), runId, controller.signal, mcqContext);
  };

  const runStudio = (
    rawQuery: string,
    options: { useAttachment?: boolean; mode?: AiStudioMode } = {},
  ): void => {
    const trimmed = rawQuery.trim();
    const useAttachment = options.useAttachment ?? true;
    const requestMode = options.mode ?? mode;
    const activeAttachment = useAttachment ? attachment : null;
    if (!trimmed && !activeAttachment) return;
    if (options.mode) setMode(options.mode);

    const request: StudioQuery = {
      query: trimmed,
      mode: requestMode,
      track,
      attachment: activeAttachment,
      attachmentText: useAttachment ? attachmentText : null,
    };
    /* PDFs and .txt notes travel to the API; images never get this far. */
    const file = activeAttachment && activeAttachment.kind !== 'image' ? attachmentFileRef.current : null;
    /* Pending MCQ context rides the next Ask-mode send, then clears — it
       never silently attaches to later turns or other modes. */
    const mcqContext = requestMode === 'ask' ? pendingMcqContext : null;
    if (pendingMcqContext) setPendingMcqContext(null);
    setQuery('');
    runRequest(request, file, turns, mcqContext);
  };

  const retryTurn = (turn: ConversationTurn): void => {
    const priorTurns = turns.filter((entry) => entry.id < turn.id);
    setTurns((prev) => prev.filter((entry) => entry.id !== turn.id));
    runRequest(turn.request, turn.file, priorTurns, turn.mcqContext);
  };

  const stopThinking = (): void => {
    abortRef.current?.abort();
  };

  const newConversation = (): void => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    setTurns([]);
    setExpandedTurnIds(new Set());
    setPendingMcqContext(null);
    setQuery('');
    clearAttachment();
    setAttachError(null);
    setCopiedTurnId(null);
    setCopyFailedTurnId(null);
    textareaRef.current?.focus();
  };

  const acceptFiles = async (files: FileList | null): Promise<void> => {
    const file = files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setAttachError('Keep uploads under 10 MB — the studio parses in memory.');
      return;
    }
    const kind = resolveAttachmentKind(file);
    if (kind === 'image') {
      /* Honest limit: no OCR yet, so never pretend to read a picture. */
      setAttachError(
        'Image OCR is not available yet, so the studio cannot read pictures. Attach the same notes as a PDF or .txt file, or type the question instead.',
      );
      return;
    }
    if (!/\.(pdf|txt)$/i.test(file.name)) {
      setAttachError('Attach a .pdf or .txt document — other formats are not parsed.');
      return;
    }
    setAttachError(null);
    setAttachment({ name: file.name, sizeBytes: file.size, kind });
    attachmentFileRef.current = file;
    setAttachmentText(kind === 'text' ? await file.text().catch(() => null) : null);
  };

  const selectMode = (nextMode: AiStudioMode): void => {
    setMode(nextMode);
    if (nextMode === 'summarize' && !attachment) setSummarizeHint(true);
  };

  /* Arrow-key navigation across the mode tabs (roving tabindex). */
  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const currentIndex = STUDIO_MODES.findIndex((entry) => entry.id === mode);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % STUDIO_MODES.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + STUDIO_MODES.length) % STUDIO_MODES.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = STUDIO_MODES.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    selectMode(STUDIO_MODES[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  };

  const toggleSavePearl = (turn: ConversationTurn): void => {
    const pearl = pearlOfTurn(turn);
    if (!pearl) return;
    const existing = savedPearls.find((entry) => entry.text === pearl.text);
    if (existing) {
      removePearl(existing.id);
      return;
    }
    savePearl({
      text: pearl.text,
      query: turn.request.query,
      track: turn.request.track,
      sourceTag: pearl.sourceTag,
      kind: 'ai',
    });
  };

  const handleCopy = async (turn: ConversationTurn): Promise<void> => {
    if (!turn.result || turn.result.source === 'error') return;
    const text =
      turn.result.source === 'api'
        ? apiPayloadToPlainText(turn.request, turn.result.payload, turn.mcqContext)
        : turn.result.source === 'local'
          ? answerToPlainText(turn.request, turn.result.answer)
          : recallPearlToPlainText(turn.result.pearl);
    const copiedOk = await copyText(text);
    if (copiedOk) {
      setCopiedTurnId(turn.id);
      setCopyFailedTurnId(null);
      window.setTimeout(() => setCopiedTurnId((current) => (current === turn.id ? null : current)), 2400);
    } else {
      setCopyFailedTurnId(turn.id);
      setCopiedTurnId(null);
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSubmit) runStudio(query);
    }
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>): void => {
    void acceptFiles(event.target.files);
    event.target.value = '';
  };

  const handleDragEnter = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (): void => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    void acceptFiles(event.dataTransfer?.files ?? null);
  };

  const attachmentBadge = attachment ? ATTACHMENT_BADGES[attachment.kind] : null;
  const latestTurnId = turns.length > 0 ? turns[turns.length - 1].id : null;

  return (
    <section
      ref={sectionRef}
      aria-label="Clinical AI Studio — medical education assistant for MBBS, NEET-PG, INI-CET and MD/MS"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn('relative', className)}
    >
      <div className="ai-studio-card relative overflow-hidden rounded-[24px] sm:rounded-[28px]">
        <div aria-hidden="true" className="ai-studio-hairline h-[2px] w-full" />
        <div className="p-4 sm:p-6 md:p-7">
          {/* ─── Header ─────────────────────────────────────────────────────── */}
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[#141b34] text-[#d6bc8a] dark:bg-[#2e3a63]"
                aria-hidden="true"
              >
                <Stethoscope className="h-[18px] w-[18px]" strokeWidth={1.7} />
              </span>
              <div className="min-w-0">
                <p className="ai-studio-eyebrow">Medical education assistant</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-[21px] leading-tight tracking-[-0.01em] text-slate-900 sm:text-[22px] dark:text-white">
                    Clinical AI Studio
                  </h2>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 text-[11px] font-medium',
                      online
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300',
                    )}
                  >
                    {online ? (
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-300" />
                    ) : (
                      <WifiOff className="h-3 w-3" aria-hidden="true" />
                    )}
                    {online ? 'Online' : 'Offline · curated vault'}
                  </span>
                </div>
                <p className="mt-1 max-w-md text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                  Ask doubts in any subject, summarise PDF notes, or generate flashcards and MCQs —
                  tuned for MBBS, NEET-PG, INI-CET and MD/MS revision.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
              {turns.length > 0 ? (
                <button
                  type="button"
                  onClick={newConversation}
                  className={cn(QUIET_ACTION_CLASS, FOCUS_RING)}
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  New conversation
                </button>
              ) : null}
              <div
                role="radiogroup"
                aria-label="Answer depth"
                className="flex items-center gap-0.5 rounded-full bg-slate-900/[0.05] p-1 dark:bg-white/[0.07]"
              >
                {TRACK_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={track === option.id}
                    aria-label={`${option.label} — ${option.hint}`}
                    title={option.hint}
                    onClick={() => setTrack(option.id)}
                    className={cn(
                      'inline-flex min-h-[40px] touch-manipulation items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-colors motion-reduce:transition-none',
                      FOCUS_RING,
                      track === option.id
                        ? 'bg-[#141b34] text-[#f8f7f2] dark:bg-[#d6bc8a] dark:text-[#141b34]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                    )}
                  >
                    {option.label}
                    <span className={cn('hidden text-[10.5px] font-medium lg:inline', track === option.id ? 'opacity-75' : 'text-slate-500 dark:text-slate-400')}>
                      {option.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ─── Conversation transcript ────────────────────────────────────── */}
          {turns.length > 0 ? (
            <div
              ref={transcriptRef}
              aria-label="Conversation"
              className="ai-transcript mb-5 max-h-[560px] space-y-6 overflow-y-auto overscroll-contain px-0.5 py-1 [&>*+*]:border-t [&>*+*]:border-slate-900/[0.06] [&>*+*]:pt-6 dark:[&>*+*]:border-white/[0.08]"
            >
              {turns.map((turn) => {
                const pearl = pearlOfTurn(turn);
                return (
                  <TurnPanel
                    key={turn.id}
                    turn={turn}
                    isLatest={turn.id === latestTurnId}
                    expanded={expandedTurnIds.has(turn.id)}
                    copied={copiedTurnId === turn.id}
                    copyFailed={copyFailedTurnId === turn.id}
                    saved={pearl !== null && savedPearls.some((entry) => entry.text === pearl.text)}
                    onToggleExpand={() =>
                      setExpandedTurnIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(turn.id)) next.delete(turn.id);
                        else next.add(turn.id);
                        return next;
                      })
                    }
                    onCopy={() => void handleCopy(turn)}
                    onToggleSave={() => toggleSavePearl(turn)}
                    onFollowUp={(question, followUpMode) =>
                      runStudio(question, { useAttachment: false, mode: followUpMode })
                    }
                    onRetry={() => retryTurn(turn)}
                    onStop={stopThinking}
                  />
                );
              })}
            </div>
          ) : null}

          {/* ─── Composer ───────────────────────────────────────────────────── */}
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (canSubmit) runStudio(query);
            }}
            className={cn(
              'relative rounded-[18px] border bg-white px-3.5 pb-2.5 pt-1.5 shadow-[0_1px_2px_rgba(20,27,52,0.04)] transition-[border-color,box-shadow] focus-within:border-[#b08d4f]/60 focus-within:ring-4 focus-within:ring-[#b08d4f]/10 motion-reduce:transition-none sm:px-4 dark:bg-[#0e1322] dark:focus-within:ring-[#d6bc8a]/10',
              summarizeHint && !attachment
                ? 'border-[#b08d4f]'
                : 'border-slate-900/[0.12] dark:border-white/[0.14]',
            )}
          >
            <div
              role="tablist"
              aria-label="Assistant mode"
              onKeyDown={handleTabKeyDown}
              className="flex w-full gap-1 overflow-x-auto border-b border-slate-900/[0.07] [scrollbar-width:none] dark:border-white/[0.08] [&::-webkit-scrollbar]:hidden"
            >
              {STUDIO_MODES.map((entry, index) => {
                const isActive = mode === entry.id;
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    ref={(element) => {
                      tabRefs.current[index] = element;
                    }}
                    id={tabIdFor(entry.id)}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    aria-controls={panelId}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => selectMode(entry.id)}
                    className={cn(
                      'relative inline-flex min-h-[40px] shrink-0 touch-manipulation items-center gap-1.5 px-2.5 text-[12.5px] transition-colors motion-reduce:transition-none',
                      FOCUS_RING,
                      isActive
                        ? 'font-semibold text-slate-900 after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:rounded-full after:bg-[#b08d4f] dark:text-white dark:after:bg-[#d6bc8a]'
                        : 'font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    <span className="sm:hidden">{entry.mobileLabel}</span>
                    <span className="hidden sm:inline">{entry.label}</span>
                  </button>
                );
              })}
            </div>

            <div role="tabpanel" id={panelId} aria-labelledby={tabIdFor(mode)}>
              {/* MCQ hand-off context waiting to ride the next Ask */}
              {pendingMcqContext ? (
                <div className="mt-2.5 flex items-center gap-2 border-l-2 border-[#b08d4f]/70 py-0.5 pl-3 pr-1">
                  <p className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">MCQ context attached</span>
                    {pendingMcqContext.moduleTitle ? ` · ${pendingMcqContext.moduleTitle}` : ''}
                    {mode === 'ask'
                      ? ' — options and your answer are sent with this question.'
                      : ' — switch to Ask to send it with your question.'}
                  </p>
                  <button
                    type="button"
                    aria-label="Remove MCQ context"
                    onClick={() => setPendingMcqContext(null)}
                    className={cn(
                      'grid h-10 w-10 shrink-0 touch-manipulation place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white',
                      FOCUS_RING,
                    )}
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
              {/* Attachment preview chip */}
              <AnimatePresence initial={false}>
                {attachment && attachmentBadge ? (
                  <motion.div
                    key={attachment.name}
                    initial={reduceMotion ? false : { opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
                    className="mt-2.5 flex w-fit max-w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-slate-300/80 bg-[#fbfaf7] py-1 pl-2.5 pr-1 dark:border-white/15 dark:bg-white/[0.05]"
                  >
                    <span className={cn('grid h-6 w-7 shrink-0 place-items-center rounded-md font-mono text-[8px] font-bold tracking-wide text-white', attachmentBadge.className)}>
                      {attachmentBadge.label}
                    </span>
                    <span className="min-w-0 truncate text-xs font-medium text-slate-800 dark:text-slate-100">{attachment.name}</span>
                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-slate-500 dark:text-slate-400">
                      {formatBytes(attachment.sizeBytes)}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Sent with your next message only, then cleared.
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${attachment.name}`}
                      onClick={clearAttachment}
                      className={cn(
                        'grid h-10 w-10 shrink-0 touch-manipulation place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-900/5 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white',
                        FOCUS_RING,
                      )}
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    </button>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <textarea
                ref={textareaRef}
                value={query}
                rows={2}
                maxLength={MAX_QUERY_CHARS}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={turns.length > 0 ? 'Ask a follow-up…' : activeMode.placeholder}
                aria-label={turns.length > 0 ? 'Ask a follow-up question' : activeMode.label}
                className="mt-2.5 max-h-[152px] min-h-[52px] w-full resize-none bg-transparent px-1 text-base leading-relaxed text-slate-800 outline-none placeholder:text-slate-500 sm:text-[14px] dark:text-slate-100 dark:placeholder:text-slate-400"
              />

              <div className="mt-1.5 flex items-center gap-1 border-t border-slate-900/[0.06] pt-2 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach a PDF or .txt (max 10 MB). Image OCR is not available yet."
                  className={cn(
                    'inline-flex min-h-[40px] shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
                    FOCUS_RING,
                  )}
                >
                  <Paperclip className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  <span>Attach</span>
                </button>

                <span className="ml-auto hidden items-center gap-1 text-[11px] text-slate-500 md:inline-flex dark:text-slate-400">
                  <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> Enter to send · Shift + Enter for a new line
                </span>
                {query.length > MAX_QUERY_CHARS * 0.8 ? (
                  <span className="font-mono text-[10.5px] tabular-nums text-slate-500">
                    {query.length}/{MAX_QUERY_CHARS}
                  </span>
                ) : null}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={cn(
                    'ml-auto inline-flex min-h-[40px] shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-full bg-[#141b34] px-5 text-xs font-semibold text-[#f8f7f2] transition-colors hover:bg-[#2e3a63] disabled:cursor-not-allowed disabled:bg-slate-900/[0.08] disabled:text-slate-500 md:ml-2 dark:bg-[#d6bc8a] dark:text-[#141b34] dark:hover:bg-[#e3cf9f] dark:disabled:bg-white/10 dark:disabled:text-slate-500',
                    FOCUS_RING,
                  )}
                >
                  {isThinking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                  )}
                  <span>{isThinking ? 'Working…' : activeMode.submitLabel}</span>
                </button>
              </div>

              {attachError ? (
                <p role="alert" className="mt-2 text-[11.5px] font-medium leading-relaxed text-rose-700 dark:text-rose-300">
                  {attachError}
                </p>
              ) : null}
            </div>
          </form>

          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept=".pdf,.txt,.png,.jpg,.jpeg,.webp"
            aria-label="Attach a PDF or text file (image OCR is not available yet)"
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={handleFileInput}
          />

          {/* ─── Suggestions (per mode, before the first turn) ──────────────── */}
          {turns.length === 0 ? (
            mode === 'summarize' ? (
              <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-slate-600 dark:text-slate-300">
                <FileUp className="h-3.5 w-3.5 shrink-0 text-[#8a6d35] dark:text-[#d6bc8a]" aria-hidden="true" />
                Drag a PDF or .txt anywhere onto this card, or use Attach (max 10 MB). Image OCR is not
                available yet — attach notes as PDF/TXT.
              </p>
            ) : (
              <div className="-mx-1 mt-3 flex snap-x items-center gap-2 overflow-x-auto px-1 pb-1 no-scrollbar">
                <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">Try</span>
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt.id}
                    type="button"
                    disabled={isThinking}
                    onClick={() => runStudio(prompt.query, { useAttachment: false, mode: prompt.mode })}
                    className={cn(
                      'ai-chip inline-flex min-h-[40px] shrink-0 touch-manipulation snap-start items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[11.5px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                      FOCUS_RING,
                    )}
                  >
                    {mode === 'flashcards' ? (
                      <Zap className="h-3 w-3 text-[#8a6d35] dark:text-[#d6bc8a]" strokeWidth={2} aria-hidden="true" />
                    ) : mode === 'mcq' ? (
                      <ListChecks className="h-3 w-3 text-[#8a6d35] dark:text-[#d6bc8a]" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Stethoscope className="h-3 w-3 text-[#8a6d35] dark:text-[#d6bc8a]" strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>{prompt.label}</span>
                  </button>
                ))}
              </div>
            )
          ) : null}

          <p className="mt-3.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0 text-[#8a6d35] dark:text-[#d6bc8a]" strokeWidth={2} aria-hidden="true" />
            {DISCLAIMER}
          </p>
        </div>

        {/* ─── Full-card dropzone overlay ─────────────────────────────────── */}
        <AnimatePresence>
          {isDragging ? (
            <motion.div
              key="studio-dropzone"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.15, ease: 'easeOut' }}
              className="pointer-events-none absolute inset-0 z-30 grid place-items-center border-2 border-dashed border-[#b08d4f]/70 bg-[#141b34]/[0.06] dark:bg-[#d6bc8a]/[0.06]"
            >
              <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-slate-300/80 bg-white px-6 py-4 shadow-lg dark:border-white/15 dark:bg-[#141b34]">
                <FileUp className="h-5 w-5 text-[#8a6d35] dark:text-[#d6bc8a]" strokeWidth={1.8} aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Drop to attach PDF / notes</p>
                <p className="font-mono text-[10px] tracking-[0.08em] text-slate-500 dark:text-slate-400">
                  .PDF · .TXT · MAX 10 MB
                </p>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}

export default ObgynAiStudioCard;
