import { t } from '@/i18n'
import { duration } from '@/i18n/format'
import { Dot, Section } from '@/ui'
import type { PeriodStats } from './sessionStats'

/** 每个项目或事项的时长与占比，项目下按任务列出。 */
export function Breakdown({ stats }: { stats: PeriodStats }) {
  return (
    <Section title={t('review.share')} contentClassName="grid gap-4 pt-3">
      {stats.share.length ? null : (
        <p className="text-sm text-muted-foreground">{t('review.nothing')}</p>
      )}
      {stats.share.map((group) => {
        const percent = Math.round((group.minutes / stats.minutes) * 100)
        return (
          <div key={group.key}>
            <div className="flex items-center gap-2">
              <Dot color={group.color} />
              <h3 className="min-w-0 flex-1 truncate">{group.name}</h3>
              <span className="text-sm tabular-nums">{duration(group.minutes)}</span>
              <span className="w-9 text-right text-sm tabular-nums text-muted-foreground">
                {percent}%
              </span>
            </div>
            {group.tasks.map((task) => (
              <p key={task.key} className="flex gap-2 pr-11 pl-4 text-sm text-muted-foreground">
                <span className="min-w-0 flex-1 truncate">{task.title}</span>
                <span className="tabular-nums">{duration(task.minutes)}</span>
              </p>
            ))}
          </div>
        )
      })}
    </Section>
  )
}
