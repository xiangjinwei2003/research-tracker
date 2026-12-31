import { languageTag } from '@/i18n'
import { cn } from '@/lib/cn'

/** 星期标题，周日为第一列。2026-11-01 是周日。 */
export function Weekdays({ style }: { style: 'narrow' | 'short' }) {
  const format = new Intl.DateTimeFormat(languageTag(), { weekday: style })
  return (
    <div className={cn('cal-weekdays', style === 'short' && 'cal-weekdays-end')} aria-hidden>
      {Array.from({ length: 7 }, (_, i) => (
        <span key={i}>{format.format(new Date(2026, 10, 1 + i))}</span>
      ))}
    </div>
  )
}
