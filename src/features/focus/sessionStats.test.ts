import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { t } from '@/i18n'
import {
  buildPeriodStats,
  heatmapWeeks,
  hourProfile,
  manualSpan,
  periodOf,
  projectShare,
  recentLabels,
  resolveSession,
  streakDays,
  sessionMinutes,
  turnPeriod,
} from './sessionStats'
import type { FocusSession } from '@/data/types'

function sess(id: string, startedAt: number): FocusSession {
  return {
    id,
    plannedMin: 30,
    startedAt,
    endedAt: startedAt + 30 * 60_000,
    completed: true,
  }
}

test('longest streak counts two adjacent local calendar days', () => {
  const a = new Date(2026, 2, 10, 15, 0, 0).getTime()
  const b = new Date(2026, 2, 11, 9, 0, 0).getTime()
  const { longest, current } = streakDays([sess('1', a), sess('2', b)], '2026-03-11')
  assert.equal(longest, 2)
  assert.equal(current, 2)
})

test('longest streak of adjacent days is 2 west of UTC', () => {
  const focusUrl = new URL('./sessionStats.ts', import.meta.url).href
  const r = spawnSync(
    process.execPath,
    [
      '--import',
      'tsx',
      '--input-type=module',
      '-e',
      `
      import assert from 'node:assert/strict'
      import { streakDays } from ${JSON.stringify(focusUrl)}
      const sess = (id, t) => ({
        id,
        plannedMin: 30,
        startedAt: t,
        endedAt: t + 30 * 60000,
        completed: true,
      })
      const a = new Date(2026, 2, 10, 15, 0, 0).getTime()
      const b = new Date(2026, 2, 11, 9, 0, 0).getTime()
      assert.equal(streakDays([sess('1', a), sess('2', b)], '2026-03-11').longest, 2)
      `,
    ],
    { encoding: 'utf8', env: { ...process.env, TZ: 'America/Los_Angeles' } },
  )
  assert.equal(r.status, 0, `${r.stderr || ''}${r.stdout || ''}`)
})

test('longest streak does not span a gap', () => {
  const a = new Date(2026, 2, 10, 12, 0, 0).getTime()
  const b = new Date(2026, 2, 11, 12, 0, 0).getTime()
  const c = new Date(2026, 2, 13, 12, 0, 0).getTime()
  const { longest } = streakDays([sess('1', a), sess('2', b), sess('3', c)], '2026-03-13')
  assert.equal(longest, 2)
})

test('a bound session with an empty title is not free focus', () => {
  const startedAt = new Date(2026, 8, 24, 9, 0, 0).getTime()
  const session: FocusSession = {
    id: 's',
    plannedMin: 30,
    startedAt,
    endedAt: startedAt + 30 * 60_000,
    completed: true,
    projectId: 'p1',
    projectTitle: '',
  }
  const projects = new Map([['p1', { id: 'p1', title: '   ' } as never]])
  const resolved = resolveSession(session, projects)
  assert.equal(resolved.projectTitle, t('ui.untitled'))
  assert.equal(resolved.label, t('ui.untitled'))
  const unbound = resolveSession(
    { ...session, projectId: undefined, projectTitle: undefined },
    projects,
  )
  assert.equal(unbound.projectTitle, t('focus.free'))
})

test('sessionMinutes floors at 1', () => {
  assert.equal(
    sessionMinutes({
      id: 's',
      plannedMin: 30,
      startedAt: 1_000,
      endedAt: 1_000 + 10_000,
      completed: false,
    }),
    1,
  )
})

test('manualSpan 以结束时间往前推时长，不能晚于现在，也不能跨到前一天', () => {
  const M = 60_000
  const now = new Date(2026, 10, 2, 10, 0).getTime()
  assert.deepEqual(manualSpan({ iso: '2026-11-02', end: '10:00', minutes: 45, now }), {
    startedAt: now - 45 * M,
    endedAt: now,
  })
  const pastEnd = new Date(2026, 9, 30, 21, 30).getTime()
  assert.deepEqual(manualSpan({ iso: '2026-10-30', end: '21:30', minutes: 90, now }), {
    startedAt: pastEnd - 90 * M,
    endedAt: pastEnd,
  })
  assert.deepEqual(manualSpan({ iso: '2026-11-02', end: '10:01', minutes: 30, now }), {
    error: t('log.future'),
  })
  assert.deepEqual(manualSpan({ iso: '2026-11-03', end: '09:00', minutes: 30, now }), {
    error: t('log.future'),
  })
  assert.deepEqual(manualSpan({ iso: '2026-11-02', end: '01:00', minutes: 90, now }), {
    error: t('log.tooEarly'),
  })
  assert.deepEqual(manualSpan({ iso: '2026-11-02', end: '09:00', minutes: 0, now }), {
    error: t('log.badLength'),
  })
  assert.deepEqual(manualSpan({ iso: '2026-11-02', end: '', minutes: 30, now }), {
    error: t('log.badEnd'),
  })
  assert.deepEqual(manualSpan({ iso: '', end: '09:00', minutes: 30, now }), {
    error: t('log.badDate'),
  })
})

test('custom labels resolve as their own item and their own share row', () => {
  const a = { ...sess('a', 1000), label: '英语' }
  const b = { ...sess('b', 2000), label: '英语' }
  const c = { ...sess('c', 3000), label: '健身' }
  const r = [a, b, c].map((s) => resolveSession(s, new Map()))
  assert.equal(r[0].label, '英语')
  assert.equal(r[0].projectTitle, '英语')
  assert.deepEqual(
    projectShare(r).map((x) => [x.name, x.minutes]),
    [
      ['英语', 60],
      ['健身', 30],
    ],
  )
  assert.deepEqual(recentLabels([a, b, c]), ['健身', '英语'])
})

test('projectShare 按任务汇总，只有未关联任务时不列任务', () => {
  const t0 = new Date(2026, 10, 2, 9).getTime()
  const p = (id: string, todoId?: string, todoTitle?: string): FocusSession => ({
    ...sess(id, t0),
    projectId: 'p1',
    projectTitle: '论文',
    todoId,
    todoTitle,
  })
  const q: FocusSession = { ...sess('q', t0), projectId: 'p2', projectTitle: '综述' }
  const share = projectShare(
    [p('a', 't1', '问卷分析'), p('b', 't1', '问卷分析'), p('c', 't2', '写引言'), p('d'), q].map(
      (s) => resolveSession(s, new Map()),
    ),
  )
  assert.deepEqual(
    share[0].tasks.map((task) => [task.title, task.minutes]),
    [
      ['问卷分析', 60],
      ['写引言', 30],
      [t('review.otherTasks'), 30],
    ],
  )
  assert.deepEqual(share[1].tasks, [])
})

test('hourProfile 跨整点拆分，补记按起止时刻计入，没有时刻的旧补记不计入', () => {
  const start = new Date(2026, 10, 2, 9, 40).getTime()
  const a: FocusSession = { ...sess('a', start), endedAt: start + 40 * 60_000 }
  const evening = new Date(2026, 10, 2, 21, 0).getTime()
  const m: FocusSession = { ...sess('m', evening), endedAt: evening + 30 * 60_000, manual: true }
  const midnight = new Date(2026, 10, 2).getTime()
  const old: FocusSession = { ...sess('o', midnight), manual: true, untimed: true }
  const hours = hourProfile([a, m, old].map((s) => resolveSession(s, new Map())))
  assert.equal(hours[9], 20)
  assert.equal(hours[10], 20)
  assert.equal(hours[21], 30)
  assert.equal(hours[0], 0)
  assert.equal(
    hours.reduce((x, y) => x + y, 0),
    70,
  )
})

test('periodOf：进行中的一段与上一段的相同天数比较，过去的一段与整段比较', () => {
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d)
  // 2026-12-30 是周三。
  assert.deepEqual(periodOf('week', '2026-12-30', '2026-12-30'), {
    start: day(2026, 12, 28),
    end: day(2027, 1, 4),
    prevStart: day(2026, 12, 21),
    prevEnd: day(2026, 12, 24),
    current: true,
  })
  const past = periodOf('month', '2026-11-15', '2026-12-30')
  assert.deepEqual([past.prevStart, past.prevEnd], [day(2026, 10, 1), day(2026, 11, 1)])
  // 3 月 31 日对应的上一段最多到 2 月底。
  assert.deepEqual(periodOf('month', '2026-03-31', '2026-03-31').prevEnd, day(2026, 3, 1))
  assert.equal(turnPeriod('month', past, 1), '2026-12-01')
  assert.equal(turnPeriod('month', past, -1), '2026-10-01')
  assert.equal(turnPeriod('week', periodOf('week', '2026-12-30', '2026-12-30'), -1), '2026-12-21')
})

test('buildPeriodStats：合计、上一段、最多的一天与已过去的天数', () => {
  const at = (d: number, h = 9) => new Date(2026, 11, d, h).getTime()
  const sessions = [sess('a', at(29)), sess('b', at(29, 14)), sess('c', at(30)), sess('d', at(22))]
  const stats = buildPeriodStats(
    sessions,
    [],
    periodOf('week', '2026-12-30', '2026-12-30'),
    '2026-12-30',
  )
  assert.equal(stats.minutes, 90)
  assert.equal(stats.prevMinutes, 30)
  assert.equal(stats.best?.iso, '2026-12-29')
  assert.equal(stats.elapsedDays, 3)
  assert.equal(stats.days.length, 7)
})

test('heatmapWeeks：今天以后为 null，新月份的第一列有标记', () => {
  const heat = heatmapWeeks([sess('a', new Date(2026, 11, 30, 9).getTime())], 6, '2026-12-30')
  assert.equal(heat.at(-1)?.monday, '2026-12-28')
  assert.deepEqual(
    heat.at(-1)?.days.map((d) => d.minutes),
    [0, 0, 30, null, null, null, null],
  )
  assert.deepEqual(
    heat.map((w) => w.newMonth),
    [false, false, true, false, false, false],
  )
})
