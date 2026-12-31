import { useMemo } from 'react'
import { useStore } from '@/data/store'
import { t } from '@/i18n'
import { duration } from '@/i18n/format'
import { Dot, Section } from '@/ui'
import { weekDigest, weekRange } from './weekDigest'

const time = (minutes: number) => (minutes ? duration(minutes) : '')
const number = (count: number) => count || ''

/** 本周各项目与其他专注的汇总，没有记录的项目不列。 */
export function WeekTable({ today }: { today: string }) {
  const projects = useStore((s) => s.projects)
  const sessions = useStore((s) => s.sessions)
  const notes = useStore((s) => s.notes)
  const digest = useMemo(
    () => weekDigest(projects, sessions, notes, weekRange(new Date(`${today}T00:00`))),
    [projects, sessions, notes, today],
  )
  const rows = digest.projects.filter(
    (p) => p.minutes || p.prevMinutes || p.done.length || p.notes.length,
  )
  return (
    <Section
      id="phd.week"
      title={t('phd.week')}
      count={digest.totalMinutes ? duration(digest.totalMinutes) : null}
      contentClassName="pt-1"
    >
      {rows.length || digest.others.length ? (
        <table className="week-table">
          <thead>
            <tr>
              <th>{t('phd.project')}</th>
              <th>{t('phd.focus')}</th>
              <th className="extra">{t('phd.lastWeek')}</th>
              <th>{t('phd.done')}</th>
              <th className="extra">{t('phd.notes')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <span className="flex items-center gap-2">
                    <Dot color={p.color} />
                    <span className="truncate">{p.name}</span>
                  </span>
                </td>
                <td>{time(p.minutes)}</td>
                <td className="extra">{time(p.prevMinutes)}</td>
                <td>{number(p.done.length)}</td>
                <td className="extra">{number(p.notes.length)}</td>
              </tr>
            ))}
            {digest.others.map((o) => (
              <tr key={o.name}>
                <td>
                  <span className="flex items-center gap-2">
                    <Dot hollow />
                    <span className="truncate">{o.name}</span>
                  </span>
                </td>
                <td>{time(o.minutes)}</td>
                <td className="extra">{time(o.prevMinutes)}</td>
                <td />
                <td className="extra" />
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="pt-2 text-sm text-muted-foreground">{t('phd.noRecords')}</p>
      )}
    </Section>
  )
}
