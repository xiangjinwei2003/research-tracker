import { addDays, format } from 'date-fns'
import { parse, weekStart } from '@/shared/lib/date'
import type { FocusSession, Project } from '@/data/types'

/** 专注数据的聚合层。这里的所有函数都是基于已持久化的专注列表的纯函数，视图只负责排版数字。把计算集中在这里，使 KPI 的定义（尤其是日均）可以在一处审查，不会在各组件之间出现偏差。 */

/** 时间戳（毫秒）对应的本地日期键（yyyy-MM-dd）。 */
export function dayKey(ms: number): string {
  return format(new Date(ms), 'yyyy-MM-dd')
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
  const projectTitle = session.projectId ? title || '未命名项目' : session.label || '自由专注'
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
    days.push({ date: d, iso: format(d, 'yyyy-MM-dd'), minutes: 0, count: 0, segments: [] })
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
  /** 任务标题；分组内没有关联任务的记录合为「未关联任务」。 */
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
    const t = tasks.get(taskKey)
    if (t) t.minutes += r.minutes
    else tasks.set(taskKey, { key: taskKey, title: title || '未关联任务', minutes: r.minutes })
  }
  for (const [key, tasks] of taskMaps) {
    // 「未关联任务」固定排在最后。只有它一项时不列出任务，分组那一行已经说明了全部。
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

/** 连续有至少一次专注的天数（统计全部历史）。`current` 从今天往前数，若今天还没有记录则从昨天往前数，使当天结束前不会判定为中断；`longest` 是历史上最长的连续天数。 */
export function streakDays(
  sessions: FocusSession[],
  now: Date,
): { current: number; longest: number } {
  const days = new Set(sessions.map((s) => dayKey(s.startedAt)))
  const todayIso = format(now, 'yyyy-MM-dd')

  let current = 0
  let cursor = days.has(todayIso) ? now : addDays(now, -1)
  while (days.has(format(cursor, 'yyyy-MM-dd'))) {
    current += 1
    cursor = addDays(cursor, -1)
  }

  let longest = 0
  let run = 0
  let prevIso = ''
  for (const iso of [...days].sort()) {
    const prev = prevIso ? parse(prevIso) : null
    run = prev && format(addDays(prev, 1), 'yyyy-MM-dd') === iso ? run + 1 : 1
    if (run > longest) longest = run
    prevIso = iso
  }
  return { current, longest }
}

export interface HeatDay {
  date: Date
  iso: string
  minutes: number
  /** 晚于当前时间：渲染为空缺，使网格不暗示这些日期没有记录。 */
  future: boolean
}

export interface HeatWeek {
  monday: Date
  /** 每个月的第一列非空，例如 7月。 */
  monthLabel: string
  days: HeatDay[]
}

/** 最近 `weeks` 列，每列从周一开始，内容为每天的分钟数，最早的在前。 */
export function heatmapWeeks(sessions: FocusSession[], weeks: number, now: Date): HeatWeek[] {
  const start = addDays(weekStart(now), -7 * (weeks - 1))
  const byIso = new Map<string, number>()
  for (const s of sessions) {
    const iso = dayKey(s.startedAt)
    byIso.set(iso, (byIso.get(iso) ?? 0) + sessionMinutes(s))
  }
  return Array.from({ length: weeks }, (_, w) => {
    const monday = addDays(start, w * 7)
    return {
      monday,
      monthLabel:
        w === 0 || format(monday, 'M') !== format(addDays(monday, -7), 'M')
          ? format(monday, 'M月')
          : '',
      days: Array.from({ length: 7 }, (_, i) => {
        const date = addDays(monday, i)
        const iso = format(date, 'yyyy-MM-dd')
        return { date, iso, minutes: byIso.get(iso) ?? 0, future: date > now }
      }),
    }
  })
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

/** 一个周期内统计视图需要的全部数据，一次计算得出。`prevStart` / `prevEnd` 表示用于对比的上一个周期（上一周或上一月）。 */
export function buildPeriodStats(args: {
  sessions: FocusSession[]
  projectById: Map<string, Project>
  start: Date
  end: Date
  prevStart: Date
  prevEnd: Date
  now: Date
}): PeriodStats {
  const { sessions, projectById, start, end, prevStart, prevEnd, now } = args
  const startMs = start.getTime()
  const endMs = end.getTime()

  const resolved = sessions
    .filter((s) => s.startedAt >= startMs && s.startedAt < endMs)
    .sort((a, b) => a.startedAt - b.startedAt)
    .map((s) => resolveSession(s, projectById))

  let minutes = 0
  for (const r of resolved) minutes += r.minutes

  const prevStartMs = prevStart.getTime()
  const prevEndMs = prevEnd.getTime()
  let prevMinutes = 0
  for (const s of sessions) {
    if (s.startedAt >= prevStartMs && s.startedAt < prevEndMs) prevMinutes += sessionMinutes(s)
  }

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
    elapsedDays: days.filter((d) => d.date <= now).length,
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
  now: number
}): { startedAt: number; endedAt: number } | { error: string } {
  const { iso, end, minutes, now } = args
  const day = parse(iso)
  if (!day) return { error: '请选择日期' }
  const hm = /^(\d{2}):(\d{2})$/.exec(end)
  if (!hm || Number(hm[1]) > 23 || Number(hm[2]) > 59) return { error: '请填写结束时间' }
  if (!(minutes >= 1)) return { error: '请选择时长' }
  const endedAt = day.getTime() + (Number(hm[1]) * 60 + Number(hm[2])) * 60_000
  const startedAt = endedAt - minutes * 60_000
  if (endedAt > now) return { error: '结束时间晚于现在' }
  if (startedAt < day.getTime()) return { error: '开始时间落到了前一天' }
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
