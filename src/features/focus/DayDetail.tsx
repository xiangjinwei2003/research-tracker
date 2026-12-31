import { Plus, X } from 'lucide-react'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { toastUndo } from '@/features/undo/undo'
import { t } from '@/i18n'
import { clock, dayTitle, duration } from '@/i18n/format'
import { Dot, IconButton, Section } from '@/ui'
import type { ResolvedSession } from './sessionStats'

/** 选中那天的每条专注记录，最早的在前。今天与过去的日子可以补记。 */
export function DayDetail({
  iso,
  today,
  rows,
}: {
  iso: string
  today: string
  rows: ResolvedSession[]
}) {
  const minutes = rows.reduce((sum, r) => sum + r.minutes, 0)
  return (
    <Section
      title={dayTitle(iso)}
      count={minutes ? duration(minutes) : null}
      contentClassName="pt-1"
      actions={
        iso <= today ? (
          <IconButton
            label={t('focus.log')}
            onClick={() => useUi.getState().open({ kind: 'log', date: iso })}
          >
            <Plus aria-hidden />
          </IconButton>
        ) : null
      }
    >
      {rows.length ? (
        <ul>
          {rows.map((r) => (
            <SessionRow key={r.session.id} row={r} />
          ))}
        </ul>
      ) : (
        <p className="pt-2 text-sm text-muted-foreground">{t('review.nothing')}</p>
      )}
    </Section>
  )
}

function SessionRow({ row }: { row: ResolvedSession }) {
  const { session, label, projectTitle, color, minutes } = row
  const extra = [
    label !== projectTitle && projectTitle,
    session.manual ? t('review.manual') : !session.completed && t('review.early'),
  ].filter(Boolean)
  return (
    <li className="session reveal-scope">
      <span className="text-sm whitespace-nowrap tabular-nums text-muted-foreground">
        {session.untimed
          ? null
          : t('date.range', { from: clock(session.startedAt), to: clock(session.endedAt) })}
      </span>
      <span className="flex min-w-0 items-center gap-2">
        <Dot color={color} />
        <span className="max-w-full shrink-0 truncate">{label}</span>
        <span className="truncate text-sm text-muted-foreground">{extra.join('  ')}</span>
      </span>
      <span className="text-sm tabular-nums">{duration(minutes)}</span>
      <IconButton
        label={t('ui.delete')}
        onClick={() =>
          toastUndo(
            t('review.removed', { title: label }),
            useStore.getState().removeSession(session.id),
          )
        }
      >
        <X aria-hidden />
      </IconButton>
      {session.note ? (
        <p className="pl-4 text-sm whitespace-pre-wrap text-muted-foreground">{session.note}</p>
      ) : null}
    </li>
  )
}
