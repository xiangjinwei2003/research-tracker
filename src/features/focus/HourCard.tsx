import { Clock } from 'lucide-react'
import { fmtMinutes } from '@/shared/lib/date'
import { cn } from '@/shared/lib/cn'
import type { PeriodStats } from './sessionStats'
import { Widget } from './Widget'

/** 时段分布下方保留标注的整点。 */
const HOUR_TICKS = [0, 6, 12, 18]

/** 时段分布：一天 24 小时里每个小时的专注分钟数，见 hourProfile。 */
export function HourCard({ stats, className }: { stats: PeriodStats; className?: string }) {
  const max = Math.max(...stats.hours)
  return (
    <Widget title="时段分布" icon={Clock} tint="text-ring" className={className}>
      {max > 0 ? (
        <div className="mt-4">
          <div role="img" aria-label="每小时专注时长" className="flex h-24 items-end gap-[3px]">
            {stats.hours.map((m, h) => (
              <span
                key={h}
                title={`${h} 点到 ${h + 1} 点：${m > 0 ? fmtMinutes(m) : '无记录'}`}
                className={cn(
                  'min-w-0 flex-1 rounded-[3px]',
                  m > 0 ? 'bg-indigo-9' : 'bg-selected',
                )}
                style={{ height: m > 0 ? `${Math.max(6, (m / max) * 100)}%` : '2px' }}
              />
            ))}
          </div>
          <div className="mt-2 flex text-sm leading-none text-muted-foreground">
            {stats.hours.map((_, h) => (
              <span key={h} className="min-w-0 flex-1 whitespace-nowrap">
                {HOUR_TICKS.includes(h) ? `${h}:00` : ''}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          {stats.count > 0 ? '该时段的记录没有起止时刻' : '该时段没有专注记录'}
        </p>
      )}
    </Widget>
  )
}
