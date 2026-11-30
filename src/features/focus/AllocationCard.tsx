import { ListTree } from 'lucide-react'
import { fmtMinutes } from '@/shared/lib/date'
import type { PeriodStats } from './sessionStats'
import { Widget } from './Widget'

/** 时间分配：每个项目或事项的时长与占比，项目下按任务汇总。 */
export function AllocationCard({ stats, className }: { stats: PeriodStats; className?: string }) {
  return (
    <Widget title="时间分配" icon={ListTree} tint="text-purple-11" className={className}>
      {stats.minutes > 0 ? (
        <ul className="mt-4 space-y-5">
          {stats.share.map((g) => {
            const frac = g.minutes / stats.minutes
            const color = g.color || 'var(--muted-foreground)'
            return (
              <li key={g.key}>
                <div className="flex items-center gap-2.5 text-sm">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: color }}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                    {g.name}
                  </span>
                  <span className="shrink-0 mono text-foreground">{fmtMinutes(g.minutes)}</span>
                  <span className="w-9 shrink-0 text-right mono text-muted-foreground">
                    {Math.round(frac * 100)}%
                  </span>
                </div>
                <div className="ml-[18px] mt-2 h-1 overflow-hidden rounded-full bg-selected">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.max(1, frac * 100)}%`, background: color }}
                  />
                </div>
                {g.tasks.length > 0 ? (
                  <ul className="ml-[18px] mt-2 space-y-1">
                    {g.tasks.map((t) => (
                      <li
                        key={t.key}
                        className="flex items-center gap-2.5 text-sm text-muted-foreground"
                      >
                        <span className="min-w-0 flex-1 truncate">{t.title}</span>
                        <span className="shrink-0 mono">{fmtMinutes(t.minutes)}</span>
                        <span aria-hidden className="w-9 shrink-0" />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">该时段没有专注记录</p>
      )}
    </Widget>
  )
}
