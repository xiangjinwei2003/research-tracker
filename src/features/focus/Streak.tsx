import { useMemo } from 'react'
import type { FocusSession } from '@/data/types'
import { t } from '@/i18n'
import { dayTitle, duration, monthName } from '@/i18n/format'
import { Section } from '@/ui'
import { heatmapWeeks, streakDays } from './sessionStats'

const HEAT_WEEKS = 26

/** 热力图的深浅：半小时、一小时、两小时为界。 */
function heat(minutes: number): string | undefined {
  if (minutes === 0) return undefined
  if (minutes < 30) return 'var(--color-indigo-4)'
  if (minutes < 60) return 'var(--color-indigo-6)'
  return minutes < 120 ? 'var(--color-indigo-8)' : 'var(--color-indigo-10)'
}

/** 连续专注的天数与近半年的热力图，按全部记录计算，不随周月切换。 */
export function Streak({ sessions, today }: { sessions: FocusSession[]; today: string }) {
  const streak = useMemo(() => streakDays(sessions, today), [sessions, today])
  // 最近的一周在前，样式从右向左排。
  const weeks = useMemo(
    () => heatmapWeeks(sessions, HEAT_WEEKS, today).reverse(),
    [sessions, today],
  )
  return (
    <Section
      id="review.streak"
      title={t('review.streak')}
      count={t('review.days', { count: streak.current })}
      actions={<span>{t('review.longest', { count: streak.longest })}</span>}
      contentClassName="pt-3"
    >
      <div role="img" aria-label={t('review.daily')} className="heat">
        {weeks.map((week) => (
          <div key={week.monday}>
            <small>{week.newMonth ? monthName(week.monday) : ''}</small>
            {week.days.map(({ iso, minutes }) => (
              <i
                key={iso}
                style={{
                  background: minutes ? heat(minutes) : undefined,
                  visibility: minutes === null ? 'hidden' : undefined,
                }}
                data-hint={
                  minutes === null
                    ? undefined
                    : `${dayTitle(iso)}\n${minutes ? duration(minutes) : t('review.nothing')}`
                }
              />
            ))}
          </div>
        ))}
      </div>
    </Section>
  )
}
