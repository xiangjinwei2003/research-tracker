import { addDays, addMonths, differenceInCalendarDays, startOfMonth } from 'date-fns'
import type { FocusSession, Project } from '@/data/types'
import { t } from '@/i18n'
import { isoDay, parse, shiftDay, weekStart } from '@/lib/date'

/** 专注记录的统计。全部是纯函数，口径（尤其是日均与环比）集中在这里，视图只负责排版。 */

/** 时间戳（毫秒）对应的本地日期键（yyyy-MM-dd）。 */
export function dayKey(ms: number): string {
  return isoDay(new Date(ms))
}

/** 一次专注的记录时长，下限为 1 分钟，使其不会显示为 0。 */
export function sessionMinutes(s: FocusSession): number {
  return Math.max(1, Math.round((s.endedAt - s.startedAt) / 60_000))
}

export interface ResolvedSession {
  session: FocusSession
  /** 项目仍存在时用当前项目标题，否则用快照；未绑定时为自由专注。 */
  projectTitle: string
  color?: string
  /** 显示标签：优先任务，其次项目，再次为自由专注。 */
  label: string
  minutes: number
}

export function resolveSession(
  session: FocusSession,
  projectById: Map<string, Project>,
): ResolvedSession {
  const live = session.projectId ? projectById.get(session.projectId) : undefined
  const title = (live ? live.title : session.projectTitle || '').trim()
  const projectTitle = session.projectId
    ? title || t('ui.untitled')
    : session.label || t('focus.free')
  const task = (session.todoTitle || '').trim()
  return {
    session,
    projectTitle,
    color: live?.color || session.color,
    label: task || projectTitle,
    minutes: sessionMinutes(session),
  }
}

/** 时间分配的分组：项目、自定义事项（如「英语」）、自由专注各为一组。 */
export function groupKey(s: FocusSession): string {
  return s.projectId ?? (s.label ? `label:${s.label}` : '__free')
}

/** 一天里某个分组的时长，用于堆叠柱。 */
export interface DaySegment {
  key: string
  color?: string
  minutes: number
}

export interface DayTotal {
  date: Date
  iso: string
  minutes: number
  count: number
  /** 按分组拆分的时长，顺序与本期时间分配一致（时长最多的分组在前）。 */
  segments: DaySegment[]
}

/** 区间 [start, end) 内每个日历日一条记录，由 `resolved` 汇总得到。`order` 按总量从大到小列出 `resolved` 中的所有分组键；分段按它排列，使同一项目在每天的堆叠柱中位置一致。 */
export function dayTotals(
  resolved: ResolvedSession[],
  start: Date,
  end: Date,
  order: string[],
): DayTotal[] {
  const days: DayTotal[] = []
  for (let d = start; d < end; d = addDays(d, 1)) {
    days.push({ date: d, iso: isoDay(d), minutes: 0, count: 0, segments: [] })
  }
  const idx = new Map(days.map((d, i) => [d.iso, i]))
  for (const r of resolved) {
    const i = idx.get(dayKey(r.session.startedAt))
    if (i == null) continue
    const day = days[i]
    day.minutes += r.minutes
    day.count += 1
    const key = groupKey(r.session)
    const seg = day.segments.find((s) => s.key === key)
    if (seg) seg.minutes += r.minutes
    else day.segments.push({ key, color: r.color, minutes: r.minutes })
  }
  const rank = new Map(order.map((k, i) => [k, i]))
  for (const d of days) {
    d.segments.sort((a, b) => rank.get(a.key)! - rank.get(b.key)!)
  }
  return days
}

/** 某个任务在本期的累计时长。 */
export interface TaskShare {
  key: string
  /** 任务标题；分组内没有关联任务的记录合为一项。 */
  title: string
  minutes: number
}

export interface ProjectShare {
  key: string
  name: string
  color?: string
  minutes: number
  /** 按任务汇总，时长多的在前。只有自定义事项或自由专注的分组为空。 */
  tasks: TaskShare[]
}

/** `resolved` 中每个项目的分钟数，从大到小（自由专注单独成行）。 */
export function projectShare(resolved: ResolvedSession[]): ProjectShare[] {
  const map = new Map<string, ProjectShare>()
  const taskMaps = new Map<string, Map<string, TaskShare>>()
  for (const r of resolved) {
    const key = groupKey(r.session)
    const hit = map.get(key)
    if (hit) hit.minutes += r.minutes
    else map.set(key, { key, name: r.projectTitle, color: r.color, minutes: r.minutes, tasks: [] })

    if (!r.session.projectId) continue
    const title = (r.session.todoTitle || '').trim()
    const taskKey = r.session.todoId ?? (title ? `title:${title}` : '__none')
    let tasks = taskMaps.get(key)
    if (!tasks) taskMaps.set(key, (tasks = new Map()))
    const known = tasks.get(taskKey)
    if (known) known.minutes += r.minutes
    else
      tasks.set(taskKey, {
        key: taskKey,
        title: title || t('review.otherTasks'),
        minutes: r.minutes,
      })
  }
  for (const [key, tasks] of taskMaps) {
    // 没有关联任务的一项固定排在最后。只有它一项时不列出任务，分组那一行已经说明了全部。
    const list = [...tasks.values()].sort(
      (a, b) => Number(a.key === '__none') - Number(b.key === '__none') || b.minutes - a.minutes,
    )
    map.get(key)!.tasks = list.length === 1 && list[0].key === '__none' ? [] : list
  }
  return [...map.values()].sort((a, b) => b.minutes - a.minutes)
}

/**
 * 一天 24 小时里每个小时的专注分钟数，计时器记录与补记都按起止时刻计入；没有真实时刻的旧补记（untimed）不计入。
 * 跨越整点的记录按实际重叠拆到各个小时。
 */
export function hourProfile(resolved: ResolvedSession[]): number[] {
  const hours = new Array<number>(24).fill(0)
  for (const r of resolved) {
    if (r.session.untimed) continue
    let t = r.session.startedAt
    const end = r.session.endedAt
    while (t < end) {
      const d = new Date(t)
      const nextHour = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate(),
        d.getHours() + 1,
      ).getTime()
      const sliceEnd = Math.min(end, nextHour)
      hours[d.getHours()] += (sliceEnd - t) / 60_000
      t = sliceEnd
    }
  }
  return hours.map((m) => Math.round(m))
}

/**
 * 连续有专注的天数，按全部记录计算。`current` 从今天往前数，今天还没有记录时从昨天数起，
 * 当天结束前不判定为中断；`longest` 是历史上最长的一段。
 */
export function streakDays(
  sessions: FocusSession[],
  today: string,
): { current: number; longest: number } {
  const days = new Set(sessions.map((s) => dayKey(s.startedAt)))
  let current = 0
  let cursor = days.has(today) ? today : shiftDay(today, -1)
  while (days.has(cursor)) {
    current += 1
    cursor = shiftDay(cursor, -1)
  }
  let longest = 0
  let run = 0
  let previous = ''
  for (const iso of [...days].sort()) {
    run = previous && shiftDay(previous, 1) === iso ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = iso
  }
  return { current, longest }
}

export interface HeatWeek {
  /** 周一的日期。 */
  monday: string
  /** 这一列是否为一个月的第一列，用来写月份。 */
  newMonth: boolean
  /** 今天以后的日子为 null。 */
  days: { iso: string; minutes: number | null }[]
}

/** 最近 `weeks` 周每天的分钟数，每列从周一开始，最早的在前。 */
export function heatmapWeeks(sessions: FocusSession[], weeks: number, today: string): HeatWeek[] {
  const byDay = new Map<string, number>()
  for (const s of sessions) {
    const iso = dayKey(s.startedAt)
    byDay.set(iso, (byDay.get(iso) ?? 0) + sessionMinutes(s))
  }
  const first = shiftDay(isoDay(weekStart(parse(today)!)), -7 * (weeks - 1))
  return Array.from({ length: weeks }, (_, w) => {
    const monday = shiftDay(first, w * 7)
    return {
      monday,
      newMonth: w > 0 && monday.slice(0, 7) !== shiftDay(monday, -7).slice(0, 7),
      days: Array.from({ length: 7 }, (_, i) => {
        const iso = shiftDay(monday, i)
        return { iso, minutes: iso > today ? null : (byDay.get(iso) ?? 0) }
      }),
    }
  })
}

export type Scope = 'week' | 'month'

/** 统计的一段时间 [start, end)，以及用来比较的上一段 [prevStart, prevEnd)。 */
export interface Period {
  start: Date
  end: Date
  prevStart: Date
  prevEnd: Date
  /** 今天在这一段里。 */
  current: boolean
}

/** `iso` 所在的一周或一月。这一段还没过完时，上一段只取相同的天数，否则对比会偏低。 */
export function periodOf(scope: Scope, iso: string, today: string): Period {
  const day = parse(iso)!
  const now = parse(today)!
  const week = scope === 'week'
  const start = week ? weekStart(day) : startOfMonth(day)
  const end = week ? addDays(start, 7) : addMonths(start, 1)
  const prevStart = week ? addDays(start, -7) : addMonths(start, -1)
  const current = now >= start && now < end
  const sameDays = addDays(prevStart, differenceInCalendarDays(now, start) + 1)
  return { start, end, prevStart, prevEnd: current && sameDays < start ? sameDays : start, current }
}

/** 往前或往后一段，返回新的一段里的第一天。 */
export function turnPeriod(scope: Scope, period: Period, by: -1 | 1): string {
  return isoDay(
    by === 1 ? period.end : scope === 'week' ? addDays(period.start, -7) : period.prevStart,
  )
}

export interface PeriodStats {
  /** 周期内的专注记录，最早的在前。 */
  resolved: ResolvedSession[]
  /** 周期内的每个日历日，包括没有记录的日期（用于绘制柱状图）。 */
  days: DayTotal[]
  minutes: number
  count: number
  /** [prevStart, prevEnd) 内的分钟数，作为环比基线（周期进行中时为同期）。 */
  prevMinutes: number
  best: DayTotal | null
  share: ProjectShare[]
  /** 一天 24 小时的时段分布，见 hourProfile。 */
  hours: number[]
  /** 计算日均用的天数：本期已经过去的天数（含今天），过去的时段为全部天数。 */
  elapsedDays: number
}

/** 一段时间内回顾页需要的全部数据，一次计算得出。 */
export function buildPeriodStats(
  sessions: FocusSession[],
  projects: Project[],
  { start, end, prevStart, prevEnd }: Period,
  today: string,
): PeriodStats {
  const projectById = new Map(projects.map((p) => [p.id, p]))
  const within = (s: FocusSession, from: Date, to: Date) =>
    s.startedAt >= from.getTime() && s.startedAt < to.getTime()

  const resolved = sessions
    .filter((s) => within(s, start, end))
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => resolveSession(s, projectById))
  const minutes = resolved.reduce((sum, r) => sum + r.minutes, 0)
  const prevMinutes = sessions.reduce(
    (sum, s) => (within(s, prevStart, prevEnd) ? sum + sessionMinutes(s) : sum),
    0,
  )

  const share = projectShare(resolved)
  const days = dayTotals(
    resolved,
    start,
    end,
    share.map((s) => s.key),
  )
  const best = days.reduce<DayTotal | null>(
    (a, b) => (b.minutes > 0 && (!a || b.minutes > a.minutes) ? b : a),
    null,
  )

  return {
    resolved,
    days,
    minutes,
    count: resolved.length,
    prevMinutes,
    best,
    share,
    hours: hourProfile(resolved),
    elapsedDays: days.filter((d) => d.iso <= today).length,
  }
}

/**
 * 补记填日期、结束时间（HH:mm）和时长，开始时间由结束时间往前推。
 * 结束时间晚于现在、开始时间落到前一天、日期或时间无效时返回给用户看的错误文字。
 */
export function manualSpan(args: {
  iso: string
  end: string
  minutes: number
  now?: number
}): { startedAt: number; endedAt: number } | { error: string } {
  const { iso, end, minutes, now = Date.now() } = args
  const day = parse(iso)
  if (!day) return { error: t('log.badDate') }
  const hm = /^(\d{2}):(\d{2})$/.exec(end)
  if (!hm || Number(hm[1]) > 23 || Number(hm[2]) > 59) return { error: t('log.badEnd') }
  if (!(minutes >= 1)) return { error: t('log.badLength') }
  const endedAt = day.getTime() + (Number(hm[1]) * 60 + Number(hm[2])) * 60_000
  const startedAt = endedAt - minutes * 60_000
  if (endedAt > now) return { error: t('log.future') }
  if (startedAt < day.getTime()) return { error: t('log.tooEarly') }
  return { startedAt, endedAt }
}

/** 用过的自定义事项名，最近用过的在前，去重。 */
export function recentLabels(sessions: FocusSession[]): string[] {
  const seen = new Set<string>()
  for (const s of [...sessions].sort((a, b) => b.startedAt - a.startedAt)) {
    if (!s.projectId && s.label) seen.add(s.label)
  }
  return [...seen]
}
