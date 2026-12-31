import type { KeyboardEvent, ReactNode, Ref } from 'react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { CLAUDE_PROMPT_MAX } from '@/platform/claudeLink'
import { Textarea } from '@/ui'
import type { PromptWriter } from './usePromptWriter'

/** 提示词输入框，下方是操作、错误，接近长度上限时显示字数。 */
export function PromptField({
  writer,
  ref,
  onKeyDown,
  children,
}: {
  writer: PromptWriter
  ref?: Ref<HTMLTextAreaElement>
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  children?: ReactNode
}) {
  const { text, running, error } = writer
  const near = text.length > CLAUDE_PROMPT_MAX * 0.9
  return (
    <div>
      <Textarea
        ref={ref}
        rows={8}
        aria-label={t('prompt.title')}
        aria-busy={running || undefined}
        value={text}
        placeholder={running ? t('prompt.writing') : undefined}
        readOnly={running}
        onChange={(e) => writer.edit(e.target.value)}
        onKeyDown={onKeyDown}
        className={cn(running && 'text-muted-foreground')}
      />
      <div className="mt-2 flex flex-wrap items-center gap-1">
        {children}
        {near ? (
          <span
            className={cn(
              'ml-auto text-sm tabular-nums',
              text.length > CLAUDE_PROMPT_MAX ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {text.length} / {CLAUDE_PROMPT_MAX}
          </span>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
