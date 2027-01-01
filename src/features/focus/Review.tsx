import { useMemo, useState } from 'react'
import NumberFlow from '@number-flow/react'
import { ChevronLeft, ChevronRight, Timer } from 'lucide-react'
import { useToday } from '@/data/clock'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { languageTag, t } from '@/i18n'
import { duration, durationParts, monthDay, monthTitle, signedPercent } from '@/i18n/format'
import { isoDay, shiftDay } from '@/lib/date'
import { Button, Empty, GlassButton, IconButton, openMenu, Page, Segmented } from '@/ui'
import { Breakdown } from './Breakdown'
import { DayDetail } from './DayDetail'
import { FocusBars } from './FocusBars'
import { focusMenu } from './focusMenu'
import { Hours } from './Hours'
import { Streak } from './Streak'
import './review.css'
import {
  buildPeriodStats,
  dayKey,
  periodOf,
  turnPeriod,
  type Period,
  type PeriodStats,
  type Scope,
} from './sessionStats'

/** 专注回顾：一段时间的合计与每日柱状图，下面是时间分配、选中那天的记录、时段与连续天数。 */
export default function Review() {
  const sessions = useStore((s) => s.sessions)
  const projects = useStore((s) => s.projects)
  const today = useToday()
  const [scope, setScope] = useState<Scope>('week')
  /** 所看的一段里的任意一天。 */
  const [anchor, setAnchor] = useState(today)
  const [picked, setPicked] = useState<string | null>(null)

  const period = useMemo(() => periodOf(scope, anchor, today), [scope, anchor, today])
  const stats = useMemo(
    () => buildPeriodStats(sessions, projects, period, today),
    [sessions, projects, period, today],
  )
  const selected = selectedDay(stats, picked, today)
  const rows = stats.resolved.filter((r) => dayKey(r.session.startedAt) === selected)

  const dock = (
    <GlassButton
      label={t('focus.start')}
      onClick={(e) => void openMenu(focusMenu(), { anchor: e.currentTarget, align: 'end' })}
    >
      <Timer aria-hidden />
    </GlassButton>
  )

  if (!sessions.length)
    return (
      <Page title={t('nav.review')} className="flex flex-1 flex-col">
        <Empty title={t('review.empty')}>
          <Button
            variant="primary"
            onClick={(e) => void openMenu(focusMenu(), { anchor: e.currentTarget })}
          >
            <Timer aria-hidden />
            {t('focus.start')}
          </Button>
          <Button onClick={() => useUi.getState().open({ kind: 'log', date: today })}>
            {t('focus.log')}
          </Button>
        </Empty>
      </Page>
    )

  return (
    <Page
      title={t('nav.review')}
      className="pt-2"
      dockCompact
      dock={dock}
      actions={
        <Segmented
          label={t('review.scope')}
          value={scope}
          options={[
            { value: 'week', label: t('review.week') },
            { value: 'month', label: t('review.month') },
          ]}
          onChange={(next) => {
            // 换范围时仍然看着同一天。
            setAnchor(selected)
            setScope(next)
          }}
        />
      }
    >
      <div className="review">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-x-4 pt-3 pb-4">
            <Total stats={stats} />
            <div className="-mr-2 ml-auto flex items-center">
              <IconButton
                label={t('review.previous')}
                onClick={() => setAnchor(turnPeriod(scope, period, -1))}
              >
                <ChevronLeft aria-hidden />
              </IconButton>
              <Button variant="plain" onClick={() => setAnchor(today)}>
                {periodText(scope, period)}
              </Button>
              <IconButton
                label={t('review.next')}
                disabled={period.current}
                onClick={() => setAnchor(turnPeriod(scope, period, 1))}
              >
                <ChevronRight aria-hidden />
              </IconButton>
            </div>
          </div>
          <FocusBars
            days={stats.days}
            scope={scope}
            today={today}
            selected={selected}
            onSelect={setPicked}
          />
        </div>
        <DayDetail iso={selected} today={today} rows={rows} />
        <Breakdown stats={stats} />
        <Hours hours={stats.hours} />
        <Streak sessions={sessions} today={today} />
      </div>
    </Page>
  )
}

/** 选中的那天。没有选过或选的不在这一段里时：今天，其次专注最多的一天，再次第一天。 */
function selectedDay(stats: PeriodStats, picked: string | null, today: string): string {
  const inside = (iso: string | null) => stats.days.some((d) => d.iso === iso)
  if (picked && inside(picked)) return picked
  return inside(today) ? today : (stats.best ?? stats.days[0]).iso
}

function periodText(scope: Scope, { start, end, current }: Period): string {
  if (current) return scope === 'week' ? t('review.thisWeek') : t('review.thisMonth')
  if (scope === 'month') return monthTitle(start)
  return t('date.range', {
    from: monthDay(isoDay(start)),
    to: monthDay(shiftDay(isoDay(end), -1)),
  })
}

function Total({ stats }: { stats: PeriodStats }) {
  const total = durationParts(stats.minutes)
  const change = stats.prevMinutes
    ? Math.round((stats.minutes / stats.prevMinutes - 1) * 100)
    : null
  return (
    <div>
      <p className="num-rounded text-title font-semibold">
        <NumberFlow value={Number(total.value)} locales={languageTag()} />
        <span className="ml-1 text-base font-medium text-muted-foreground">{total.unit}</span>
      </p>
      <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground tabular-nums">
        <span>{t('review.sessions', { count: stats.count })}</span>
        {stats.elapsedDays ? (
          <span>
            {t('review.average', { time: duration(Math.round(stats.minutes / stats.elapsedDays)) })}
          </span>
        ) : null}
        {change === null ? null : (
          <span>{t('review.change', { percent: signedPercent(change) })}</span>
        )}
      </p>
    </div>
  )
}
