import type { KeyboardEvent } from 'react'
import { t } from '@/i18n'
import { dayTitle, duration, weekday } from '@/i18n/format'
import { cn } from '@/lib/cn'
import type { DayTotal, Scope } from './sessionStats'

/** 月视图里写出日期的几天，其余只画柱子。 */
const MONTH_TICKS = new Set([1, 5, 10, 15, 20, 25, 30])

interface Props {
  days: DayTotal[]
  scope: Scope
  today: string
  selected: string
  onSelect: (iso: string) => void
}

/** 每天的专注时长，按项目颜色堆叠。点柱子或按左右键选日。 */
export function FocusBars({ days, scope, today, selected, onSelect }: Props) {
  const max = Math.max(30, ...days.map((d) => d.minutes))
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    const next = step ? days[days.findIndex((d) => d.iso === selected) + step] : undefined
    if (!next) return
    e.preventDefault()
    onSelect(next.iso)
    e.currentTarget.querySelector<HTMLElement>(`[data-iso="${next.iso}"]`)?.focus()
  }
  return (
    <div
      key={scope}
      role="group"
      aria-label={t('review.daily')}
      className={cn('bars', scope === 'month' && 'bars-month')}
      onKeyDown={onKeyDown}
    >
      {/* 按位置而不是日期作 key：翻到另一周时柱子从原来的高度过渡到新的高度。 */}
      {days.map((d, index) => {
        const date = d.date.getDate()
        const total = d.minutes ? duration(d.minutes) : ''
        return (
          <button
            key={index}
            type="button"
            data-iso={d.iso}
            tabIndex={d.iso === selected ? 0 : -1}
            aria-pressed={d.iso === selected}
            aria-current={d.iso === today ? 'date' : undefined}
            aria-label={`${dayTitle(d.iso)} ${total || t('review.nothing')}`}
            data-hint={`${dayTitle(d.iso)}\n${total || t('review.nothing')}`}
            onClick={() => onSelect(d.iso)}
          >
            {scope === 'week' ? <span className="bar-label">{total}</span> : null}
            <span className="bar" style={{ height: `${(d.minutes / max) * 100}%` }}>
              {d.segments.map((s) => (
                <span
                  key={s.key}
                  style={{
                    flex: `${s.minutes} 0 0`,
                    background: s.color || 'var(--muted-foreground)',
                  }}
                />
              ))}
            </span>
            <span className="h-5">
              {scope === 'week' ? weekday(d.iso) : MONTH_TICKS.has(date) ? date : ''}
            </span>
          </button>
        )
      })}
    </div>
  )
}
