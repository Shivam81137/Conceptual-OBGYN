import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, FocusEvent, KeyboardEvent, ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUp,
  ArrowUpRight,
  CornerDownLeft,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  Copy,
  FileText,
  FileUp,
  GraduationCap,
  Library,
  Loader2,
  MessageCircle,
  Paperclip,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  WifiOff,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useRecallStore, type SavedPearl } from '@/store/useRecallStore';
import { usePrefersReducedMotion } from '@/hooks/useEnvironment';
import { EASE_OUT_EXPO } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { requestObgynAssist, type ObgynAssistEngine, type ObgynAssistPayload } from '@/api/obgynAssist';
import { StudioMarkdown } from '@/components/landing/StudioMarkdown';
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
    placeholder: 'Ask a clinical question — e.g. “MgSO4 regimen in eclampsia”',
    submitLabel: 'Ask',
  },
  {
    id: 'summarize',
    label: 'Summarise PDF / notes',
    mobileLabel: 'Summarise',
    icon: FileText,
    placeholder: 'Attach a lecture PDF or paste your notes to get the high-yield summary',
    submitLabel: 'Summarise',
  },
  {
    id: 'flashcards',
    label: 'Flashcards',
    mobileLabel: 'Flashcards',
    icon: Zap,
    placeholder: 'Enter a topic — e.g. “Postpartum haemorrhage” — to get exam-ready flashcards',
    submitLabel: 'Generate',
  },
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_QUERY_CHARS = 2000;

const TRACK_OPTIONS: readonly { id: StudioTrack; label: string; hint: string }[] = [
  { id: 'NEET_UG', label: 'UG', hint: 'MBBS depth' },
  { id: 'NEET_PG', label: 'PG', hint: 'NEET-PG depth' },
];

/** Browser connectivity — drives the "Offline · curated vault" status. */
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
  pdf: { label: 'PDF', className: 'bg-gradient-to-br from-rose-500 to-red-600' },
  image: { label: 'IMG', className: 'bg-gradient-to-br from-sky-500 to-indigo-600' },
  text: { label: 'TXT', className: 'bg-gradient-to-br from-teal-500 to-emerald-600' },
};

/** Client mode → server mode mapping for POST /ai/obgyn-assist. */
const MODE_TO_API: Record<AiStudioMode, 'ask' | 'summarize_pdf' | 'flashcards'> = {
  ask: 'ask',
  summarize: 'summarize_pdf',
  flashcards: 'flashcards',
};

/** Live-engine badge per provider the chain can answer from. */
const ENGINE_BADGES: Record<ObgynAssistEngine, { label: string; className: string }> = {
  omniroute: {
    label: 'OmniRoute',
    className: 'border-fuchsia-400/30 bg-fuchsia-500/[0.08] text-fuchsia-600 dark:border-fuchsia-300/25 dark:bg-fuchsia-400/10 dark:text-fuchsia-300',
  },
  gemini: {
    label: 'Gemini',
    className: 'border-[#1A73E8]/25 bg-[#1A73E8]/[0.07] text-[#1A73E8] dark:border-[#8AB4F8]/25 dark:bg-[#8AB4F8]/10 dark:text-[#8AB4F8]',
  },
  openrouter: {
    label: 'OpenRouter',
    className: 'border-violet-400/30 bg-violet-500/[0.08] text-violet-600 dark:border-violet-300/25 dark:bg-violet-400/10 dark:text-violet-300',
  },
  groq: {
    label: 'Groq · GPT-OSS',
    className: 'border-amber-400/30 bg-amber-500/[0.08] text-amber-600 dark:border-amber-300/25 dark:bg-amber-400/10 dark:text-amber-300',
  },
  pollinations: {
    label: 'Open-Source AI',
    className: 'border-teal-400/30 bg-teal-500/[0.08] text-teal-600 dark:border-teal-300/25 dark:bg-teal-400/10 dark:text-teal-300',
  },
  curated: {
    label: 'Curated Vault',
    className: 'border-slate-300/60 bg-slate-500/[0.06] text-slate-500 dark:border-white/15 dark:bg-white/[0.05] dark:text-slate-400',
  },
};

/** What the drawer is currently showing. */
type StudioResult =
  | { source: 'api'; payload: ObgynAssistPayload }
  | { source: 'local'; answer: StudioAnswer; /** Why the live engine was not used (shown to the student). */ fallbackReason?: string }
  | { source: 'recall'; pearl: SavedPearl };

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

/** Wall-clock stamp for a live answer, shown in the provenance row. */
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

const trackLabelFor = (track: StudioTrack): string =>
  track === 'NEET_UG' ? 'UG · NCERT + Core' : 'PG · Williams + Shaw';

const modeLabelFor = (mode: AiStudioMode): string =>
  STUDIO_MODES.find((entry) => entry.id === mode)?.label ?? 'Ask Clinical Doubt';

/** Attachment-only requests still need a prompt for the API. */
const buildApiPrompt = (request: StudioQuery): string => {
  if (request.query) return request.query;
  const name = request.attachment?.name;
  if (request.mode === 'flashcards') {
    return name ? `Generate rapid-fire flashcards from "${name}".` : 'Generate rapid-fire flashcards from the attached notes.';
  }
  return name ? `Summarize the attached document "${name}".` : 'Summarize the attached document.';
};

const answerToPlainText = (request: StudioQuery, answer: StudioAnswer): string => {
  const lines: string[] = [`Conceptual OBGYN · ${trackLabelFor(request.track)} · ${modeLabelFor(request.mode)}`];

  if (request.query) lines.push(`Q: ${request.query}`);
  if (request.attachment) lines.push(`Source: ${request.attachment.name}`);
  lines.push('', `🎯 High-Yield NEET Pearl: ${answer.pearl}`, '');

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

  lines.push(`Sources: ${answer.sources.join(' · ')}`);
  return lines.join('\n');
};

/**
 * Live answers often repeat the pearl as a 🎯 block before the core section,
 * but the card already shows it in the banner. Drop the repeat so nothing is
 * read twice — the core concept stays untouched.
 */
const stripRepeatedPearl = (markdown: string): string => {
  const match = markdown.match(/(\*\*)?(🧠|Core Clinical Concept)/);
  if (!match || match.index === undefined || match.index === 0) return markdown;
  const head = markdown.slice(0, match.index);
  if (!/pearl|🎯/i.test(head)) return markdown;
  return markdown.slice(match.index).trimStart();
};

const apiPayloadToPlainText = (request: StudioQuery, payload: ObgynAssistPayload): string => {
  const lines: string[] = [`Conceptual OBGYN · ${trackLabelFor(request.track)} · ${modeLabelFor(request.mode)}`];
  if (request.query) lines.push(`Q: ${request.query}`);
  if (payload.meta.document) lines.push(`Source: ${payload.meta.document.name}`);
  lines.push('', `🎯 High-Yield Exam Pearl: ${payload.highYieldPearl}`, '', stripRepeatedPearl(payload.answer), '');
  lines.push(`Sources: ${payload.sourceTag}`);
  if (payload.references.length > 0) {
    lines.push('References:');
    payload.references.forEach((reference) => lines.push(`• ${reference}`));
  }
  lines.push(
    '',
    'AI-generated for UG / PG revision - verify every dose, cut-off and guideline against the current primary source before clinical use.',
  );
  const engine = ENGINE_BADGES[payload.meta.engine].label;
  lines.push(`Generated by: ${engine}${payload.meta.model ? ` (${payload.meta.model})` : ''}`);
  return lines.join('\n');
};

const recallPearlToPlainText = (pearl: SavedPearl): string => {
  const lines: string[] = [`Conceptual OBGYN · ${trackLabelFor(pearl.track)} · Offline Vault`, ''];
  if (pearl.query) lines.push(`Q: ${pearl.query}`, '');
  lines.push(`🎯 High-Yield Exam Pearl: ${pearl.text}`);
  if (pearl.sourceTag) lines.push('', `Sources: ${pearl.sourceTag}`);
  return lines.join('\n');
};

/* ------------------------------------------------------- answer rendering */

/** Picks a single contextual emoji for a section heading — never decorative noise. */
const titleEmoji = (title: string, fallback: string): string => {
  const key = title.toLowerCase();
  if (key.includes('trap') || key.includes('mistake') || key.includes('pitfall')) return '⚠️';
  if (key.includes('viva') || key.includes('clinical') || key.includes('anchor') || key.includes('application')) return '🩺';
  if (key.includes('rapid') || key.includes('recall') || key.includes('flash')) return '⚡';
  if (key.includes(' vs ') || key.includes('compare') || key.includes('map') || key.includes('phase')) return '📊';
  return fallback;
};

function BlockTitle({ children, icon }: { children: ReactNode; icon: string }): JSX.Element {
  return (
    <div className="mb-2.5 flex items-center gap-2">
      <span aria-hidden="true" className="text-[13px] leading-none">{icon}</span>
      <h4 className="text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-200">{children}</h4>
    </div>
  );
}

function AnswerTable({ block }: { block: AnswerTableBlock }): JSX.Element {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200/70 bg-white/60 dark:border-white/10 dark:bg-white/[0.03]">
      <table className="w-full min-w-[560px] border-collapse text-left text-[12.5px]">
        <thead>
          <tr className="border-b border-slate-200/80 dark:border-white/10">
            {block.columns.map((column) => (
              <th
                key={column}
                className="whitespace-nowrap px-3 py-2 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={cn(
                    'px-3 py-2.5 align-top leading-relaxed',
                    cellIndex === 0 ? 'font-semibold text-slate-700 dark:text-slate-100' : 'text-slate-600 dark:text-slate-300',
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
          className="rounded-xl border border-slate-200/80 bg-white/70 p-3 shadow-sm dark:border-white/10 dark:bg-white/[0.05]"
        >
          <div className="flex items-start gap-2">
            <span className="mt-0.5 grid h-5 min-w-[26px] shrink-0 place-items-center rounded-md bg-gradient-to-br from-blue-600 to-teal-500 px-1 font-mono text-[9px] font-bold text-white">
              Q{index + 1}
            </span>
            <p className="text-[12.5px] font-semibold leading-snug text-slate-800 dark:text-slate-100">{card.q}</p>
          </div>
          <div className="mt-2 flex items-start gap-2 border-t border-dashed border-slate-200/80 pt-2 dark:border-white/10">
            <span className="mt-0.5 grid h-5 min-w-[26px] shrink-0 place-items-center rounded-md bg-slate-100 px-1 font-mono text-[9px] font-bold text-slate-500 dark:bg-white/10 dark:text-slate-400">
              A{index + 1}
            </span>
            <p className="text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-300">{card.a}</p>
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
          <BlockTitle icon={titleEmoji(block.title, '🧠')}>{block.title}</BlockTitle>
          <ul className="space-y-2">
            {block.items.map((item) => (
              <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-gradient-to-br from-blue-500 to-teal-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    case 'steps':
      return (
        <div>
          <BlockTitle icon="🪜">{block.title}</BlockTitle>
          <ol className="space-y-2.5">
            {block.items.map((item, index) => (
              <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-gradient-to-br from-blue-600 to-teal-500 font-mono text-[10px] font-bold text-white">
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
          <BlockTitle icon="📊">{block.title}</BlockTitle>
          <AnswerTable block={block} />
        </div>
      );
    case 'flashcards':
      return (
        <div>
          <BlockTitle icon="⚡">{block.title}</BlockTitle>
          <AnswerFlashcards block={block} />
        </div>
      );
  }
}

/* --------------------------------------------------------- composing status */

/** One honest status line while the answer is composed — no fake source list. */
function ThinkingPanel(): JSX.Element {
  return (
    <div role="status" aria-live="polite" className="flex items-center gap-2.5 py-1.5">
      <Loader2
        className="h-4 w-4 shrink-0 animate-spin text-[#1A73E8] dark:text-[#8AB4F8]"
        strokeWidth={2}
        aria-hidden="true"
      />
      <p className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300">
        Preparing a guideline-checked answer…
      </p>
    </div>
  );
}

/* ----------------------------------------------------------- answer panel */

/** The signature emerald/indigo glass banner wrapping the 🎯 pearl. */
/** Renders `**bold**` spans from model output without pulling in a markdown parser. */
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

function PearlBanner({ text, label = 'High-Yield Exam Pearl' }: { text: string; label?: string }): JSX.Element {
  return (
    <div
      role="note"
      className="relative mt-3.5 overflow-hidden rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-400/[0.14] via-teal-400/[0.08] to-indigo-500/[0.12] px-3.5 py-3 sm:px-4 dark:border-emerald-300/20"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-emerald-400/80 via-teal-300/70 to-indigo-400/80"
      />
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="text-base leading-none">
          🎯
        </span>
        <div className="min-w-0">
          <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
            {label}
          </p>
          <p className="mt-1 text-[13.5px] font-medium leading-relaxed text-slate-800 sm:text-[13px] dark:text-slate-100">
            {renderInlineBold(text)}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The 1-click deep-dive loop: 3 clickable glass pills under every answer. */
const FOLLOW_UP_EMOJI = ['💬', '🔍', '📚'] as const;

function FollowUpChips({ questions, onPick }: { questions: readonly string[]; onPick: (question: string) => void }): JSX.Element | null {
  if (questions.length === 0) return null;
  return (
    <div className="mt-4 border-t border-dashed border-slate-200/70 pt-3 dark:border-white/10">
      <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
        <span aria-hidden="true" className="text-[11px] leading-none">🧭</span>
        Keep exploring
      </span>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {questions.map((question, index) => (
          <motion.button
            key={question}
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => onPick(question)}
            className="chip-glass group flex min-h-[44px] w-full touch-manipulation items-start gap-2 rounded-xl px-3 py-2.5 text-left text-[12px] font-medium text-slate-600 transition-colors duration-150 hover:text-[#1A73E8] sm:inline-flex sm:min-h-0 sm:w-auto sm:items-center sm:gap-1.5 sm:rounded-full sm:py-1.5 sm:text-[11px] dark:text-slate-300 dark:hover:text-[#8AB4F8]"
          >
            <span aria-hidden="true" className="mt-0.5 shrink-0 text-[12px] leading-none sm:mt-0">
              {FOLLOW_UP_EMOJI[index % FOLLOW_UP_EMOJI.length]}
            </span>
            <span className="line-clamp-2 min-w-0 flex-1 sm:line-clamp-1 sm:flex-none">{question}</span>
            <ArrowUpRight
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-[#1A73E8] sm:mt-0 sm:h-3 sm:w-3 dark:group-hover:text-[#8AB4F8]"
              strokeWidth={2}
              aria-hidden="true"
            />
          </motion.button>
        ))}
      </div>
    </div>
  );
}

function EngineChip({ engine, model }: { engine: ObgynAssistEngine; model?: string | null }): JSX.Element {
  const badge = ENGINE_BADGES[engine];
  return (
    <span
      title={model ?? undefined}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.08em]',
        badge.className,
      )}
    >
      <Zap className="h-2.5 w-2.5" strokeWidth={2.2} aria-hidden="true" />
      {badge.label}
    </span>
  );
}

/** Real guideline / textbook citations the live engine returned alongside the answer. */
function ReferencesRow({ references }: { references: readonly string[] }): JSX.Element | null {
  if (references.length === 0) return null;
  return (
    <div className="mt-4 rounded-xl border border-slate-200/70 bg-white/50 px-3 py-3 sm:px-3.5 dark:border-white/10 dark:bg-white/[0.03]">
      <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
        <Library className="h-3 w-3" aria-hidden="true" />
        Evidence &amp; references
      </span>
      <ul className="mt-2 space-y-1.5">
        {references.map((reference) => (
          <li
            key={reference}
            className="flex items-start gap-2 text-[12px] leading-relaxed text-slate-600 sm:text-[11.5px] dark:text-slate-300"
          >
            <span
              aria-hidden="true"
              className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-gradient-to-r from-blue-500 to-teal-400"
            />
            <span className="min-w-0 break-words">{reference}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Professional revision caveat shown under every answer. */
function ClinicalDisclaimer({ curated }: { curated: boolean }): JSX.Element {
  return (
    <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400 sm:text-[10.5px] dark:text-slate-500">
      <ShieldCheck className="mt-px h-3 w-3 shrink-0 text-teal-500 dark:text-teal-400" strokeWidth={2} aria-hidden="true" />
      {curated
        ? 'Curated from vetted textbooks and guidelines for UG / PG revision. Confirm every dose and cut-off against the current primary source before clinical use.'
        : 'AI-assisted for UG / PG revision. Confirm every dose, cut-off and guideline against the current primary source before clinical use.'}
    </p>
  );
}

interface ActionBarProps {
  copied: boolean;
  saved: boolean;
  onCopy: () => void;
  onClear: () => void;
  onToggleSave: () => void;
}

function ActionBar({ copied, saved, onCopy, onClear, onToggleSave }: ActionBarProps): JSX.Element {
  return (
    <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:flex-wrap sm:items-center">
      <button
        type="button"
        aria-pressed={saved}
        onClick={onToggleSave}
        className={cn(
          'chip-glass inline-flex min-h-[42px] touch-manipulation items-center justify-center gap-1.5 rounded-full px-2 py-2 text-[11px] font-semibold transition-all duration-150 sm:min-h-0 sm:px-3 sm:py-1.5',
          saved
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-slate-600 hover:text-[#1A73E8] dark:text-slate-300 dark:hover:text-[#8AB4F8]',
        )}
      >
        {saved ? (
          <BookmarkCheck className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Bookmark className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
        )}
        <span className="sm:hidden">{saved ? 'Saved' : 'Save'}</span>
        <span className="hidden sm:inline">{saved ? 'Saved to Vault ✓' : 'Save to Vault (⌘K)'}</span>
      </button>
      <button
        type="button"
        onClick={onCopy}
        className="chip-glass inline-flex min-h-[42px] touch-manipulation items-center justify-center gap-1.5 rounded-full px-2 py-2 text-[11px] font-semibold text-slate-600 transition-all duration-150 hover:text-[#1A73E8] sm:min-h-0 sm:px-3 sm:py-1.5 dark:text-slate-300 dark:hover:text-[#8AB4F8]"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" strokeWidth={2.2} aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
        )}
        <span className="sm:hidden">{copied ? 'Copied' : 'Copy'}</span>
        <span className="hidden sm:inline">{copied ? 'Copied to Notes' : 'Copy to Revision Notes'}</span>
      </button>
      <button
        type="button"
        onClick={onClear}
        className="chip-glass inline-flex min-h-[42px] touch-manipulation items-center justify-center gap-1.5 rounded-full px-2 py-2 text-[11px] font-semibold text-slate-600 transition-all duration-150 hover:text-slate-900 sm:min-h-0 sm:px-3 sm:py-1.5 dark:text-slate-300 dark:hover:text-white"
      >
        <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
        <span className="sm:hidden">Clear</span>
        <span className="hidden sm:inline">Clear / Ask Another</span>
      </button>
    </div>
  );
}

interface ResultPanelProps {
  request: StudioQuery;
  result: StudioResult;
  copied: boolean;
  saved: boolean;
  onCopy: () => void;
  onClear: () => void;
  onFollowUp: (question: string) => void;
  onToggleSave: () => void;
}

function ResultPanel({ request, result, copied, saved, onCopy, onClear, onFollowUp, onToggleSave }: ResultPanelProps): JSX.Element {
  const TrackIcon = request.track === 'NEET_UG' ? GraduationCap : Stethoscope;
  const heading =
    result.source === 'recall'
      ? result.pearl.query || 'Saved pearl'
      : request.query || request.attachment?.name || 'Uploaded document';

  /* One short, human line — the senior-resident voice, not decoration. */
  const coachLine =
    result.source === 'recall'
      ? '🔖 Revisit this pearl whenever you have a spare minute — spaced recall wins.'
      : request.mode === 'flashcards'
        ? '⚡ Cover each answer, say it aloud, then check — active recall beats rereading.'
        : request.mode === 'summarize'
          ? '📄 Skim the bold lines first; they carry most of the marks.'
          : request.track === 'NEET_UG'
            ? '💪 You’ve got this — lock the pearl first, then the bold numbers.'
            : '🩺 Exam-ready — focus on the bold numbers and the classic trap.';

  return (
    <div aria-live="polite">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1A73E8]/20 bg-[#1A73E8]/[0.07] px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#1A73E8] dark:border-[#8AB4F8]/25 dark:bg-[#8AB4F8]/10 dark:text-[#8AB4F8]">
          <TrackIcon className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
          {trackLabelFor(request.track)}
        </span>
        <span className="rounded-full border border-slate-200/80 bg-white/60 px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400">
          {result.source === 'recall' ? 'Offline Vault' : modeLabelFor(request.mode)}
        </span>
        <span className="w-full min-w-0 text-[11.5px] leading-snug text-slate-500 sm:w-auto sm:flex-1 sm:truncate sm:text-xs dark:text-slate-400">
          “{heading}”
        </span>
      </div>

      <p className="mt-2.5 text-[11.5px] font-medium leading-relaxed text-slate-500 dark:text-slate-400">
        {coachLine}
      </p>

      {result.source === 'api' ? (
        <>
          <PearlBanner text={result.payload.highYieldPearl} />
          <div className="mt-4 max-h-[56dvh] overflow-y-auto overscroll-contain pr-1 sm:max-h-[440px]">
            <StudioMarkdown markdown={stripRepeatedPearl(result.payload.answer)} />
          </div>
          <ReferencesRow references={result.payload.references} />
          <FollowUpChips questions={result.payload.followUpQuestions} onPick={onFollowUp} />

          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/70 pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                Sources
              </span>
              <span className="max-w-full rounded-full border border-slate-200/70 bg-white/60 px-2 py-0.5 text-[10px] leading-snug text-slate-500 break-words dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400">
                {result.payload.sourceTag}
              </span>
              <EngineChip engine={result.payload.meta.engine} model={result.payload.meta.model} />
              <span className="rounded-full border border-slate-200/70 bg-white/60 px-2 py-0.5 font-mono text-[10px] tabular-nums text-slate-400 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-500">
                {(result.payload.meta.durationMs / 1000).toFixed(1)}s · {formatGeneratedAt(result.payload.meta.generatedAtISO)}
              </span>
              {result.payload.meta.document ? (
                <span className="max-w-full rounded-full border border-slate-200/70 bg-white/60 px-2 py-0.5 text-[10px] leading-snug text-slate-500 break-words dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400">
                  {result.payload.meta.document.name} · {result.payload.meta.document.characters.toLocaleString()} chars parsed
                </span>
              ) : null}
            </div>
            <ActionBar copied={copied} saved={saved} onCopy={onCopy} onClear={onClear} onToggleSave={onToggleSave} />
          </div>
        </>
      ) : result.source === 'local' ? (
        <>
          <PearlBanner text={result.answer.pearl} label="High-Yield NEET Pearl" />
          <div className="mt-4 max-h-[56dvh] space-y-5 overflow-y-auto overscroll-contain pr-1 sm:max-h-[440px]">
            {result.answer.blocks.map((block, index) => (
              <AnswerBlockView key={index} block={block} />
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/70 pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                Sources
              </span>
              {result.answer.sources.map((source) => (
                <span
                  key={source}
                  className="max-w-full rounded-full border border-slate-200/70 bg-white/60 px-2 py-0.5 text-[10px] leading-snug text-slate-500 break-words dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400"
                >
                  {source}
                </span>
              ))}
              <EngineChip engine="curated" />
            </div>
            <ActionBar copied={copied} saved={saved} onCopy={onCopy} onClear={onClear} onToggleSave={onToggleSave} />
          </div>
        </>
      ) : (
        <>
          <PearlBanner text={result.pearl.text} label="Saved in Offline Vault" />
          <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Saved {formatSavedAt(result.pearl.savedAtISO)}</span>
            {result.pearl.sourceTag ? (
              <span className="rounded-full border border-slate-200/70 bg-white/60 px-2 py-0.5 text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-400">
                {result.pearl.sourceTag}
              </span>
            ) : null}
          </div>
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200/70 pt-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {result.pearl.query ? (
                <button
                  type="button"
                  onClick={() => onFollowUp(result.pearl.query)}
                  className="chip-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-[#1A73E8] transition-colors duration-150 dark:text-[#8AB4F8]"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                  Ask the full question
                </button>
              ) : null}
            </div>
            <ActionBar copied={copied} saved={saved} onCopy={onCopy} onClear={onClear} onToggleSave={onToggleSave} />
          </div>
        </>
      )}

      <ClinicalDisclaimer
        curated={result.source !== 'api' || result.payload.meta.engine === 'curated'}
      />
    </div>
  );
}

/* ------------------------------------------------------------------- card */

/**
 * ObgynAiStudioCard
 * ---------------------------------------------------------------------------
 * The flagship "Free OBGYN AI Assistant & PDF Summarizer" glass studio that
 * sits under the UG / PG portals: an omnibox composer (mode pills,
 * drag-and-drop PDF zone, auto-expanding input), one-tap clinical starter
 * prompts, and an expandable frosted answer drawer with a compact composing
 * status, 🎯 pearl banner, markdown comparison tables, 1-click follow-up
 * pills and Save-to-Quick-Recall.
 *
 * Answers come from POST /api/v1/ai/obgyn-assist (multipart when a PDF is
 * attached, JSON otherwise); every network failure silently degrades to the
 * deterministic on-device vault so the studio never stalls empty-handed.
 */
export function ObgynAiStudioCard({ className }: { className?: string }): JSX.Element {
  const fileInputId = useId();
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
  const [composerFocused, setComposerFocused] = useState(false);
  const [summarizeHint, setSummarizeHint] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'thinking' | 'ready'>('idle');
  const [pending, setPending] = useState<StudioQuery | null>(null);
  const [result, setResult] = useState<StudioResult | null>(null);
  const [copied, setCopied] = useState(false);

  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const attachmentFileRef = useRef<File | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const isThinking = phase === 'thinking';
  const canSubmit = (query.trim().length >= 3 || attachment !== null) && !isThinking;
  const activeMode = STUDIO_MODES.find((entry) => entry.id === mode) ?? STUDIO_MODES[0];
  const starterPrompts = STUDIO_STARTER_PROMPTS.filter((prompt) => prompt.mode === (mode === 'summarize' ? 'ask' : mode));
  const auraActive = composerFocused || isDragging || isThinking;

  /* The portal spotlight steers the studio's clinical depth (portal → AI only);
     the nonce re-announces repeat clicks on the already-spotlit portal. */
  useEffect(() => {
    if (spotlightTrack) setTrack(spotlightTrack);
  }, [spotlightTrack, spotlightNonce]);

  /* “Ask AI Why →” from the Revision Studio hands the question over here:
     fill the composer, surface the card and focus the input without auto-running. */
  useEffect(() => {
    if (!aiPrefill) return undefined;
    setMode('ask');
    setTrack(aiPrefill.track);
    setQuery(aiPrefill.query);
    const timer = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      textareaRef.current?.focus({ preventScroll: true });
      consumeAiPrefill();
    }, reduceMotion ? 60 : 220);
    return () => window.clearTimeout(timer);
  }, [aiPrefill, consumeAiPrefill, reduceMotion]);

  /* A pearl handed over from the ⌘K palette expands straight into the drawer. */
  useEffect(() => {
    if (!revealPearl) return;
    setTrack(revealPearl.track);
    setPending({ query: revealPearl.query, mode: 'ask', track: revealPearl.track, attachment: null, attachmentText: null });
    setResult({ source: 'recall', pearl: revealPearl });
    setCopied(false);
    setPhase('ready');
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

  /* The transient dropzone highlight after picking Summarize mode. */
  useEffect(() => {
    if (!summarizeHint) return undefined;
    const timer = window.setTimeout(() => setSummarizeHint(false), 2600);
    return () => window.clearTimeout(timer);
  }, [summarizeHint]);

  /* Nudge the drawer into view once the answer lands. */
  useEffect(() => {
    if (phase !== 'ready') return undefined;
    const timer = window.setTimeout(() => {
      drawerRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [phase, reduceMotion]);

  const executeStudio = async (request: StudioQuery, file: File | null, runId: number, signal: AbortSignal): Promise<void> => {
    const apiEligible = request.query.length > 0 || file !== null;

    let outcome: StudioResult;
    if (apiEligible) {
      try {
        const payload = await requestObgynAssist({
          prompt: buildApiPrompt(request),
          mode: MODE_TO_API[request.mode],
          track: request.track,
          file,
          signal,
        });
        outcome = { source: 'api', payload };
      } catch (error) {
        if (runId !== runIdRef.current) return;
        /* Degrade to the on-device vault, but tell the student it is not a live answer. */
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        const status = (error as { status?: number }).status;
        outcome = {
          source: 'local',
          answer: resolveStudioAnswer(request),
          fallbackReason: offline
            ? 'You are offline — showing a curated answer from the on-device vault.'
            : status === 429
              ? 'The live AI is busy (rate limit) — showing a curated answer. Try again in a minute.'
              : 'The live AI is unavailable right now — showing a curated answer from the on-device vault.',
        };
      }
    } else {
      outcome = { source: 'local', answer: resolveStudioAnswer(request) };
    }

    if (runId !== runIdRef.current) return;

    setResult(outcome);
    setPhase('ready');
  };

  const runStudio = (
    rawQuery: string,
    options: { track?: StudioTrack; useAttachment?: boolean; mode?: AiStudioMode } = {},
  ): void => {
    const trimmed = rawQuery.trim();
    const useAttachment = options.useAttachment ?? true;
    const requestMode = options.mode ?? mode;
    const activeAttachment = useAttachment ? attachment : null;
    if (!trimmed && !activeAttachment) return;
    const activeTrack = options.track ?? track;
    if (options.track) setTrack(options.track);

    const request: StudioQuery = {
      query: trimmed,
      mode: requestMode,
      track: activeTrack,
      attachment: activeAttachment,
      attachmentText: useAttachment ? attachmentText : null,
    };

    /* Images stay on-device; PDFs and .txt notes travel to the API. */
    const file = activeAttachment && activeAttachment.kind !== 'image' ? attachmentFileRef.current : null;

    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPending(request);
    setResult(null);
    setCopied(false);
    setPhase('thinking');

    void executeStudio(request, file, runId, controller.signal);
  };

  const acceptFiles = async (files: FileList | null): Promise<void> => {
    const file = files?.[0];
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setAttachError('Keep uploads under 10 MB — the studio parses in memory.');
      return;
    }
    const kind = resolveAttachmentKind(file);
    /* Guard the drag-and-drop path (the picker's accept=.pdf,.txt,.png,.jpg
       only filters the dialog): anything else would be uploaded verbatim to the
       API and then rejected by the server's 415 file filter. */
    if (kind !== 'image' && !/\.(pdf|txt)$/i.test(file.name)) {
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

  const resetStudio = (): void => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    setPhase('idle');
    setResult(null);
    setPending(null);
    setQuery('');
    setAttachment(null);
    setAttachmentText(null);
    attachmentFileRef.current = null;
    setAttachError(null);
    setCopied(false);
    textareaRef.current?.focus();
  };

  /* The pearl currently on screen → the entry the Offline Vault saves. */
  const activePearl = useMemo(() => {
    if (!result) return null;
    if (result.source === 'api') return { text: result.payload.highYieldPearl, sourceTag: result.payload.sourceTag };
    if (result.source === 'local') return { text: result.answer.pearl, sourceTag: result.answer.sources[0] ?? null };
    return { text: result.pearl.text, sourceTag: result.pearl.sourceTag };
  }, [result]);

  const savedPearl = activePearl ? savedPearls.find((pearl) => pearl.text === activePearl.text) ?? null : null;

  const toggleSavePearl = (): void => {
    if (!activePearl || !pending) return;
    if (savedPearl) {
      removePearl(savedPearl.id);
      return;
    }
    savePearl({
      text: activePearl.text,
      query: pending.query,
      track: pending.track,
      sourceTag: activePearl.sourceTag,
      kind: 'ai',
    });
  };

  const handleCopy = async (): Promise<void> => {
    if (!result || !pending) return;
    const text =
      result.source === 'api'
        ? apiPayloadToPlainText(pending, result.payload)
        : result.source === 'local'
          ? answerToPlainText(pending, result.answer)
          : recallPearlToPlainText(result.pearl);
    const copiedOk = await copyText(text);
    if (copiedOk) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSubmit) runStudio(query);
    }
  };

  const handleComposerBlur = (event: FocusEvent<HTMLFormElement>): void => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setComposerFocused(false);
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

  return (
    <section
      ref={sectionRef}
      aria-label="Free OBGYN AI assistant and PDF summarizer"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn('relative', className)}
    >
      {/* ─── Ambient bioluminescent aura · brightens on focus / drag / thinking ── */}
      <motion.div
        aria-hidden="true"
        initial={false}
        animate={{ opacity: isThinking && !reduceMotion ? [0.55, 1, 0.55] : auraActive ? 1 : 0.45 }}
        transition={
          isThinking && !reduceMotion
            ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
            : { duration: 0.45, ease: 'easeOut' }
        }
        className="pointer-events-none absolute -inset-3 rounded-[46px] bg-gradient-to-r from-sky-500/20 via-teal-400/20 to-indigo-500/20 blur-3xl"
      />

      {/* ─── Animated gradient hairline that wraps the glass card ─────────────── */}
      <div className="relative rounded-[28px] bg-gradient-to-br from-[#4285F4]/35 via-[#14B8A6]/30 to-[#6366F1]/35 p-px sm:rounded-[36px]">
        <div
          className="relative overflow-hidden rounded-[27px] border border-white/70 bg-white/75 p-4 shadow-[0_30px_80px_-40px_rgba(30,64,175,0.4),0_10px_28px_-20px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-2xl backdrop-saturate-[190%] transition-all duration-500 sm:rounded-[35px] sm:p-5 md:p-6 dark:border-white/10 dark:bg-[#0F1423]/75 dark:shadow-[0_30px_80px_-34px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)]"
          style={{
            backgroundImage:
              'radial-gradient(95% 85% at 0% 0%, rgba(66,133,244,0.09), transparent 55%), radial-gradient(90% 85% at 100% 0%, rgba(20,184,166,0.1), transparent 52%), radial-gradient(90% 80% at 50% 100%, rgba(99,102,241,0.06), transparent 58%)',
          }}
        >
          {/* ─── Header ─────────────────────────────────────────────────────────── */}
          <div className="relative mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#1A73E8] via-[#2563EB] to-[#0D9488] text-white shadow-[0_12px_24px_-12px_rgba(37,99,235,0.75),inset_0_1px_0_rgba(255,255,255,0.35)]"
                aria-hidden="true"
              >
                <Sparkles className="h-[19px] w-[19px]" strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[17px] font-bold tracking-[-0.025em] text-slate-900 sm:text-xl dark:text-white">
                    Clinical AI Studio
                  </h2>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      online
                        ? 'border-emerald-500/20 bg-emerald-50/80 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300'
                        : 'border-amber-500/20 bg-amber-50/80 text-amber-700 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-300',
                    )}
                  >
                    {online ? (
                      <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50 motion-reduce:animate-none" />
                        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      </span>
                    ) : (
                      <WifiOff className="h-3 w-3" aria-hidden="true" />
                    )}
                    {online ? 'Online' : 'Offline · curated vault'}
                  </span>
                </div>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Ask clinical questions, summarise lecture PDFs or generate flashcards — answers include an exam pearl and references.
                </p>
              </div>
            </div>

            <div
              role="radiogroup"
              aria-label="Answer depth"
              className="flex shrink-0 items-center gap-1 self-start rounded-full border border-slate-200/80 bg-white/70 p-1 shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.06]"
            >
              {TRACK_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={track === option.id}
                  title={option.hint}
                  onClick={() => setTrack(option.id)}
                  className={cn(
                    'h-7 rounded-full px-3 text-[11px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40',
                    track === option.id
                      ? 'bg-slate-900 text-white shadow-[0_6px_14px_-8px_rgba(15,23,42,0.6)] dark:bg-white dark:text-slate-900'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {/* ─── Composer ───────────────────────────────────────────────────────── */}
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (canSubmit) runStudio(query);
            }}
            onFocus={() => setComposerFocused(true)}
            onBlur={handleComposerBlur}
            className={cn(
              'relative rounded-[20px] border border-slate-200/70 bg-white/90 px-3.5 pb-3 pt-2.5 shadow-[0_12px_36px_-26px_rgba(15,23,42,0.35),inset_0_1px_0_rgba(255,255,255,1)] backdrop-blur-xl transition-all duration-300 focus-within:border-teal-500/45 focus-within:shadow-[0_18px_44px_-24px_rgba(13,148,136,0.3),0_0_0_3px_rgba(20,184,166,0.08)] sm:px-4',
              'dark:border-white/10 dark:bg-[#0E1322]/90 dark:focus-within:shadow-[0_18px_44px_-24px_rgba(20,184,166,0.35),0_0_0_3px_rgba(45,212,191,0.08)]',
              summarizeHint && !attachment && 'border-teal-500 shadow-[0_18px_44px_-24px_rgba(13,148,136,0.3),0_0_0_3px_rgba(20,184,166,0.08)]',
            )}
          >
            {/* Mode switch — what the studio should do with the input */}
            <div role="tablist" aria-label="Assistant mode" className="flex w-full gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {STUDIO_MODES.map((entry) => {
                const isActive = mode === entry.id;
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => selectMode(entry.id)}
                    className={cn(
                      'inline-flex h-8 shrink-0 touch-manipulation items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40',
                      isActive
                        ? 'bg-gradient-to-r from-teal-500/15 via-sky-500/10 to-blue-500/10 text-teal-800 ring-1 ring-inset ring-teal-500/15 dark:from-teal-400/15 dark:via-sky-400/10 dark:to-blue-400/10 dark:text-teal-200 dark:ring-teal-300/15'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    <span className="sm:hidden">{entry.mobileLabel}</span>
                    <span className="hidden sm:inline">{entry.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Attachment preview chip */}
            <AnimatePresence initial={false}>
              {attachment && attachmentBadge ? (
                <motion.div
                  key={attachment.name}
                  initial={reduceMotion ? false : { opacity: 0, y: -4, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="mt-2.5 flex w-fit max-w-full items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white/75 px-2.5 py-1.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-white/[0.06]"
                >
                  <span className={cn('grid h-6 w-7 shrink-0 place-items-center rounded-md font-mono text-[8px] font-bold tracking-wide text-white', attachmentBadge.className)}>
                    {attachmentBadge.label}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700 dark:text-slate-200">{attachment.name}</span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">{formatBytes(attachment.sizeBytes)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${attachment.name}`}
                    onClick={() => {
                      setAttachment(null);
                      setAttachmentText(null);
                      attachmentFileRef.current = null;
                    }}
                    className="grid h-7 w-7 shrink-0 touch-manipulation place-items-center rounded-full text-slate-400 transition-colors duration-150 hover:bg-slate-900/5 hover:text-slate-700 sm:h-5 sm:w-5 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {/* Auto-expanding input */}
            <textarea
              ref={textareaRef}
              value={query}
              rows={2}
              maxLength={MAX_QUERY_CHARS}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={activeMode.placeholder}
              aria-label={activeMode.label}
              className="mt-2 max-h-[152px] min-h-[52px] w-full resize-none bg-transparent px-1 text-base leading-relaxed text-slate-800 outline-none placeholder:text-slate-400 sm:text-sm dark:text-slate-100 dark:placeholder:text-slate-500"
            />

            {/* Action rail */}
            <div className="mt-2 flex items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-white/5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Attach a PDF or .txt (max 10 MB)"
                className="inline-flex h-9 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <Paperclip className="h-4 w-4 sm:h-3.5 sm:w-3.5" strokeWidth={1.8} aria-hidden="true" />
                <span>Attach</span>
              </button>

              <span className="ml-auto hidden items-center gap-1 text-[10.5px] text-slate-400 md:inline-flex dark:text-slate-500">
                <CornerDownLeft className="h-3 w-3" aria-hidden="true" /> Enter to send · Shift + Enter for a new line
              </span>
              {query.length > MAX_QUERY_CHARS * 0.8 ? (
                <span className="font-mono text-[10px] tabular-nums text-slate-400">{query.length}/{MAX_QUERY_CHARS}</span>
              ) : null}

              <button
                type="submit"
                disabled={!canSubmit}
                className="ml-auto inline-flex h-9 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#1A73E8] to-[#0D9488] px-4 text-xs font-semibold text-white shadow-[0_10px_20px_-10px_rgba(13,148,136,0.65),inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-200 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/50 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-300 disabled:shadow-none md:ml-2 dark:disabled:bg-white/15 dark:disabled:text-slate-500"
              >
                {isThinking ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <ArrowUp className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                )}
                <span>{isThinking ? 'Working…' : activeMode.submitLabel}</span>
              </button>
            </div>

            {attachError ? <p className="mt-2 text-[11px] font-medium text-rose-500">{attachError}</p> : null}
          </form>

          <input
            ref={fileInputRef}
            id={fileInputId}
            type="file"
            accept=".pdf,.txt,.png,.jpg"
            aria-label="Attach a PDF, text or image file"
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
            onChange={handleFileInput}
          />

          {/* ─── Suggestions (per mode) ─────────────────────────────────────────── */}
          {mode === 'summarize' && !attachment ? (
            <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
              <FileUp className="h-3.5 w-3.5 text-teal-600 dark:text-teal-300" aria-hidden="true" />
              Drag a PDF or .txt anywhere onto this card, or use Attach (max 10 MB).
            </p>
          ) : (
            <div className="-mx-1 mt-3 flex snap-x items-center gap-2 overflow-x-auto px-1 pb-1 no-scrollbar">
              <span className="shrink-0 text-[11px] font-medium text-slate-400 dark:text-slate-500">Try</span>
              {starterPrompts.map((prompt) => (
                <button
                  key={prompt.id}
                  type="button"
                  onClick={() => runStudio(prompt.query, { track: prompt.track, useAttachment: false, mode: prompt.mode })}
                  className="inline-flex h-8 shrink-0 touch-manipulation snap-start items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/70 bg-white/70 px-3 text-[11.5px] font-medium text-slate-600 shadow-[0_1px_0_rgba(255,255,255,0.8)] transition-all hover:border-teal-500/30 hover:bg-white hover:text-slate-900 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-300 dark:shadow-none dark:hover:bg-white/10 dark:hover:text-white"
                >
                  {mode === 'flashcards' ? (
                    <Zap className="h-3 w-3 text-amber-500" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Stethoscope className="h-3 w-3 text-teal-600 dark:text-teal-300" strokeWidth={2} aria-hidden="true" />
                  )}
                  <span>{prompt.label}</span>
                </button>
              ))}
            </div>
          )}

          <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-slate-400 dark:text-slate-500">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            For exam revision. AI can make mistakes — verify against current guidelines before clinical use.
          </p>

          {/* ─── Expandable glass response drawer ──────────────────────────────── */}
          <AnimatePresence initial={false}>
            {phase !== 'idle' ? (
              <motion.div
                key="studio-drawer"
                layout
                initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { height: { type: 'tween', duration: 0.42, ease: EASE_OUT_EXPO }, opacity: { duration: 0.24, ease: 'easeOut' } }
                }
                className="overflow-hidden"
              >
                <div ref={drawerRef} className="pt-4 sm:pt-5">
                  <div className="rounded-[20px] border border-white/70 bg-white/65 p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-xl sm:p-4 md:p-5 dark:border-white/10 dark:bg-white/[0.04]">
                    {isThinking ? (
                      <ThinkingPanel />
                    ) : result && pending ? (
                      <ResultPanel
                        request={pending}
                        result={result}
                        copied={copied}
                        saved={savedPearl !== null}
                        onCopy={() => void handleCopy()}
                        onClear={resetStudio}
                        onFollowUp={(question) => runStudio(question, { useAttachment: false, mode: 'ask', track: pending.track })}
                        onToggleSave={toggleSavePearl}
                      />
                    ) : null}
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* ─── Full-card dropzone overlay ────────────────────────────────────── */}
          <AnimatePresence>
            {isDragging ? (
              <motion.div
                key="studio-dropzone"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-[24px] border-2 border-dashed border-blue-400/60 bg-blue-500/[0.08] backdrop-blur-sm sm:rounded-[32px]"
              >
                <div className="chip-glass flex flex-col items-center gap-1.5 rounded-2xl px-6 py-4">
                  <FileUp className="h-5 w-5 text-[#1A73E8] dark:text-[#8AB4F8]" strokeWidth={1.8} aria-hidden="true" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-100">Drop to attach PDF / notes</p>
                  <p className="font-mono text-[10px] tracking-[0.08em] text-slate-400">.PDF · .TXT · .PNG · .JPG</p>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

export default ObgynAiStudioCard;
