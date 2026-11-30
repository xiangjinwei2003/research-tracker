import { format } from 'date-fns'
import { Flame } from 'lucide-react'
import { fmtMinutes } from '@/shared/lib/date'
import { cn } from '@/shared/lib/cn'
import type { HeatWeek } from './sessionStats'
import { Widget, WidgetNumber } from './Widget'

const WEEKDAY_CN = ['一', '二', '三', '四', '五', '六', '日'] as const

/** 连续专注天数，下方是近 16 周热力图。两者都按全部记录计算，不随周月切换。 */
export function RhythmCard({
  streak,
  heat,
  className,
}: {
  streak: { current: number; longest: number }
  heat: HeatWeek[]
  className?: string
}) {
  return (
    <Widget
      title="连续专注"
      icon={Flame}
      tint="text-warn"
      className={className}
      aside={<span className="text-sm text-muted-foreground">最长 {streak.longest} 天</span>}
    >
      <WidgetNumber className="mt-4" value={streak.current} unit="天" />
      <div className="mt-5 max-w-full overflow-x-auto overflow-y-hidden">
        <div className="inline-flex gap-1">
          <div className="mr-1 flex flex-col gap-1 pt-4.5">
            {WEEKDAY_CN.map((w, i) => (
              <span
                key={w}
                className="flex h-3 w-4 items-center text-sm leading-none text-muted-foreground"
              >
                {i % 2 === 0 ? w : ''}
              </span>
            ))}
          </div>
          {heat.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1">
              <span className="h-3.5 overflow-visible whitespace-nowrap text-sm leading-none text-muted-foreground">
                {week.monthLabel}
              </span>
              {week.days.map((d) => (
                <span
                  key={d.iso}
                  title={
                    d.future
                      ? undefined
                      : `${format(d.date, 'M月d日')}：${d.minutes > 0 ? fmtMinutes(d.minutes) : '无记录'}`
                  }
                  className={cn(
                    'h-3 w-3 rounded-[3px]',
                    d.future
                      ? 'opacity-0'
                      : d.minutes === 0
                        ? 'bg-selected'
                        : d.minutes < 30
                          ? 'bg-indigo-4'
                          : d.minutes < 60
                            ? 'bg-indigo-6'
                            : d.minutes < 120
                              ? 'bg-indigo-8'
                              : 'bg-indigo-10',
                  )}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </Widget>
  )
}
