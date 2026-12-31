import { useMemo } from 'react'
import { groupByDay } from '@/data/notes'
import { useStore } from '@/data/store'
import type { NoteEntry } from '@/data/types'
import { t } from '@/i18n'
import { dayTitle } from '@/i18n/format'
import { cn } from '@/lib/cn'
import './notes.css'
import { NoteRow } from './NoteRow'
import { useNoteEditor } from './useNoteEditor'

interface Props {
  /** 要显示的日期，今天在最前。 */
  days: string[]
  today: string
  /** 右侧栏与小窗：字号小一档，只有今天，不写日期标题。 */
  compact?: boolean
}

/** 一组日期的笔记。 */
export function NotesView({ days, today, compact = false }: Props) {
  const notes = useStore((s) => s.notes)
  const byDay = useMemo(() => groupByDay(notes), [notes])
  const { handlers, ghostId } = useNoteEditor(days, today)

  return (
    <div className={cn('grid gap-8', compact && 'notes-compact')}>
      {days.map((date) => {
        const entries = byDay.get(date) ?? (date === today ? [ghost(ghostId(date), date)] : [])
        return (
          <section
            key={date}
            aria-label={dayTitle(date)}
            className={cn(date !== today && 'section-lazy')}
          >
            {compact ? null : (
              <h2 className="mb-2 flex gap-2 text-sm text-muted-foreground">
                {date === today ? (
                  <span className="font-semibold text-foreground">{t('date.today')}</span>
                ) : null}
                {dayTitle(date)}
              </h2>
            )}
            <ul className="grid gap-1">
              {entries.map((entry) => (
                <NoteRow
                  key={entry.id}
                  entry={entry}
                  ghost={!byDay.has(date)}
                  handlers={handlers}
                />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

const ghost = (id: string, date: string): NoteEntry => ({
  id,
  date,
  text: '',
  level: 0,
  createdAt: '',
  updatedAt: '',
})
