import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';
import { cn } from '@/lib/utils';

/**
 * StudioMarkdown
 * ---------------------------------------------------------------------------
 * Calm ivory/ink-styled GFM renderer for live studio answers: generous
 * line-height, a restrained heading scale, contained table scrolling, and
 * leading emoji stripped from headings so model decoration never shouts.
 * Blockquotes read as clinical statements (used by auto-generated MCQs).
 * Raw HTML is intentionally left un-parsed — model output only ever renders
 * as safe markdown nodes.
 */

const MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => <Heading level={1}>{children}</Heading>,
  h2: ({ children }) => <Heading level={2}>{children}</Heading>,
  h3: ({ children }) => <Heading level={3}>{children}</Heading>,
  h4: ({ children }) => <Heading level={4}>{children}</Heading>,
  h5: ({ children }) => <Heading level={4}>{children}</Heading>,
  h6: ({ children }) => <Heading level={4}>{children}</Heading>,
  p: ({ children }) => (
    <p className="my-2.5 text-[13.5px] leading-[1.75] text-slate-700 first:mt-0 last:mb-0 [li_&]:my-0 dark:text-slate-200">
      {children}
    </p>
  ),
  strong: ({ children }) => <strong className="font-semibold text-slate-900 dark:text-white">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  ul: ({ children }) => <ul className="my-2.5 list-disc space-y-1.5 pl-5 marker:text-[#b08d4f] dark:marker:text-[#d6bc8a]">{children}</ul>,
  ol: ({ children }) => (
    <ol className="my-2.5 list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-[#8a6d35] dark:marker:text-[#d6bc8a]">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="text-[13.5px] leading-[1.7] text-slate-700 [&>ol]:my-1.5 [&>p]:my-0 [&>ul]:my-1.5 dark:text-slate-200">
      {children}
    </li>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-[#b08d4f]/60 py-0.5 pl-3.5 pr-1 text-[13px] text-slate-700 dark:text-slate-200 [&>p]:my-0 [&>p]:italic">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-5 border-slate-900/[0.07] dark:border-white/[0.09]" />,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="text-[#2e3a63] underline decoration-[#b08d4f]/60 underline-offset-2 hover:decoration-[#b08d4f] dark:text-[#c7d2fe]"
    >
      {children}
    </a>
  ),
  code: ({ children }) => (
    <code className="rounded-md bg-slate-900/[0.06] px-1.5 py-0.5 font-mono text-[11.5px] text-slate-700 dark:bg-white/10 dark:text-slate-200">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-xl border border-slate-200/70 bg-white/60 p-3 text-[11.5px] leading-relaxed dark:border-white/10 dark:bg-white/[0.04]">
      {children}
    </pre>
  ),
  /* ─── Signature comparison-table shell ──────────────────────────────────── */
  table: ({ children }) => (
    <div className="my-3.5 overflow-x-auto rounded-xl border border-slate-900/[0.08] dark:border-white/10">
      <table className="w-full min-w-[480px] border-collapse text-left text-[12.5px] sm:min-w-[520px]">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-slate-900/[0.03] dark:bg-white/[0.04]">{children}</thead>,
  tr: ({ children }) => (
    <tr className="border-b border-slate-900/[0.06] last:border-b-0 dark:border-white/[0.08]">{children}</tr>
  ),
  th: ({ children }) => (
    <th
      scope="col"
      className="whitespace-nowrap px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300"
    >
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2.5 align-top leading-relaxed text-slate-700 first:font-semibold first:text-slate-800 dark:text-slate-200 dark:first:text-slate-50 [&[align=center]]:text-center">
      {children}
    </td>
  ),
};

/** Drops leading emoji/symbol decoration ("🧠 Core…") from model headings. */
function stripHeadingDecoration(children: React.ReactNode): React.ReactNode {
  if (typeof children === 'string') {
    return children.replace(/^[\s\p{Extended_Pictographic}\uFE0F\u200D]+/u, '');
  }
  if (Array.isArray(children) && children.length > 0) {
    const [first, ...rest] = children;
    const cleaned = stripHeadingDecoration(first);
    return cleaned === first ? children : [cleaned, ...rest];
  }
  return children;
}

function Heading({ level, children }: { level: 1 | 2 | 3 | 4; children?: React.ReactNode }): JSX.Element {
  const Tag = level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5';
  return (
    <Tag
      className={cn(
        'font-semibold tracking-tight text-slate-900 first:mt-0 dark:text-slate-50',
        level === 1 ? 'mb-2 mt-5 text-[15px]' : level === 2 ? 'mb-1.5 mt-5 text-[13.5px]' : 'mb-1.5 mt-4 text-[13px]',
      )}
    >
      {stripHeadingDecoration(children)}
    </Tag>
  );
}

export function StudioMarkdown({ markdown, className }: { markdown: string; className?: string }): JSX.Element {
  return (
    <div className={cn('min-w-0 break-words text-slate-700 dark:text-slate-200', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

export default StudioMarkdown;
