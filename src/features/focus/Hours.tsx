import { t } from '@/i18n'
import { duration } from '@/i18n/format'
import { Section } from '@/ui'

const HOUR_TICKS = [0, 6, 12, 18]

const hourText = (h: number) => `${h}:00`

/** 一天 24 小时里每个小时的专注时长。收起时写最多的那个小时。 */
export function Hours({ hours }: { hours: number[] }) {
  const max = Math.max(...hours)
  return (
    <Section
      id="review.hours"
      title={t('review.hours')}
      summary={max ? hourText(hours.indexOf(max)) : null}
      contentClassName="pt-4"
    >
      <div role="img" aria-label={t('review.hours')} className="hours">
        {hours.map((minutes, h) => (
          <span
            key={h}
            className={minutes ? 'on' : undefined}
            style={minutes ? { height: `${(minutes / max) * 100}%` } : undefined}
            data-hint={`${hourText(h)}\n${minutes ? duration(minutes) : t('review.nothing')}`}
          />
        ))}
      </div>
      <div aria-hidden className="mt-1 grid grid-cols-4 text-sm text-muted-foreground tabular-nums">
        {HOUR_TICKS.map((h) => (
          <span key={h}>{hourText(h)}</span>
        ))}
      </div>
    </Section>
  )
}
