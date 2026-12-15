import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

/**
 * In-place text field used by every editor surface.
 *
 * The field inherits the reading view's type scale from `className`, so turning
 * edit mode on does not reflow the page: only the border and focus ring change.
 */

export interface EditableTextProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  maxLength: number;
  className?: string;
}

const FIELD_CLASS =
  'w-full min-w-0 rounded-md border border-dashed border-slate-300/90 bg-white/80 px-2 py-1 text-inherit shadow-none outline-none transition-colors placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-500/15 dark:border-white/20 dark:bg-white/[0.06] dark:focus:border-indigo-400/70 dark:focus:bg-white/[0.09] dark:focus:ring-indigo-400/20';

export function EditableText({
  label,
  value,
  onChange,
  multiline = false,
  rows = 2,
  maxLength,
  className,
}: EditableTextProps): JSX.Element {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${node.scrollHeight}px`;
  }, [value]);

  if (multiline) {
    return (
      <textarea
        ref={textareaRef}
        aria-label={label}
        value={value}
        rows={rows}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        className={cn(FIELD_CLASS, 'resize-none overflow-hidden leading-relaxed', className)}
      />
    );
  }

  return (
    <input
      type="text"
      aria-label={label}
      value={value}
      maxLength={maxLength}
      onChange={(event) => onChange(event.target.value)}
      className={cn(FIELD_CLASS, className)}
    />
  );
}
