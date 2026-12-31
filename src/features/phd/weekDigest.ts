import { addDays, format } from 'date-fns'
import { weekStart } from '@/shared/lib/date'
import { projectShare, resolveSession } from '@/features/focus/sessionStats'
import { notesOfDay } from '@/data/notes'
import { outlineText } from '@/features/prompts/promptDraft'
import { folderName } from '@/platform/claudeLink'
import { visibleTodos } from '@/data/selectors'
import type { AppState, FocusSession, NoteEntry, Project } from '@/data/types'

/**
 * 博士申请页的 Research Tracker 汇总：一段时间里各项目的专注、完成、笔记与截止，
 * 页面的「本周」表格（自然周）与评估的索引（过去 7 天）共用。只有纯函数。
 */

export interface WeekRange {
  start: Date
  end: Date
  prevStart: Date
}

/** 本周（周一 00:00 起）与上一周的边界。 */
export function weekRange(now: Date): WeekRange {
  const start = weekStart(now)
  return { start, end: addDays(start, 7), prevStart: addDays(start, -7) }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** 评估范围：现在往前 7×24 小时，以及再之前的 7×24 小时。 */
export function lastSevenDays(now: Date): WeekRange {
  return {
    start: new Date(now.getTime() - 7 * DAY_MS),
    end: now,
    prevStart: new Date(now.getTime() - 14 * DAY_MS),
  }
}

/** 分钟换成小时，保留一位小数。 */
export function hoursOf(min: number): number {
  return Math.round((min / 60) * 10) / 10
}

/** 一个项目这一周的情况。博士申请页的表格和交给模型的材料都由它生成。 */
export interface ProjectWeek {
  id: string
  name: string
  color: string
  folder?: string
  minutes: number
  prevMinutes: number
  /** 本周专注时长最多的任务，最多 4 项，不含未关联任务的专注。 */
  topTasks: { title: string; minutes: number }[]
  /** 本周勾掉的任务（按 doneAt），早的在前；at 为「11月24日」。 */
  done: { title: string; at: string }[]
  /** 本周关联到这个项目的笔记，每条连同子条目。 */
  notes: string[]
  /** 最近的未完成且有截止日期的任务，含已逾期。 */
  nextDue: { title: string; date: string } | null
}

/** 不属于未归档项目的专注：自定义事项、自由专注、已归档项目。 */
export interface OtherFocus {
  name: string
  minutes: number
  prevMinutes: number
}

export interface WeekDigest {
  projects: ProjectWeek[]
  others: OtherFocus[]
  /** 本周没有关联项目的笔记，按日期和顺序，带相对缩进。 */
  looseNotes: string[]
  totalMinutes: number
  prevTotalMinutes: number
}

const inRange = (ms: number, start: Date, end: Date) => ms >= start.getTime() && ms < end.getTime()

/** 一周的笔记按是否关联项目分开：关联项目的条目连同子条目归到项目，其余逐条保留缩进。 */
function splitWeekNotes(notes: NoteEntry[], start: Date, end: Date) {
  const startIso = format(start, 'yyyy-MM-dd')
  const endIso = format(end, 'yyyy-MM-dd')
  const days = [
    ...new Set(notes.filter((n) => n.date >= startIso && n.date < endIso).map((n) => n.date)),
  ].sort()
  const byProject = new Map<string, string[]>()
  const loose: string[] = []
  for (const date of days) {
    const day = notesOfDay(notes, date)
    for (let i = 0; i < day.length;) {
      const n = day[i]
      if (n.projectId) {
        let j = i + 1
        while (j < day.length && day[j].level > n.level) j++
        const text = outlineText(day.slice(i, j))
        if (text) byProject.set(n.projectId, [...(byProject.get(n.projectId) ?? []), text])
        i = j
      } else {
        if (n.text.trim()) loose.push(`${'  '.repeat(n.level)}${n.text.trim()}`)
        i++
      }
    }
  }
  return { byProject, loose }
}

/**
 * 这一周每个未归档项目的专注、完成、笔记与下一个截止，加上不属于项目的专注和笔记。
 * 项目按本周专注时长排列，本周没有任何记录的项目排在最后，保持原来的顺序。
 */
export function weekDigest(
  projects: Project[],
  sessions: FocusSession[],
  notes: NoteEntry[],
  week: WeekRange,
): WeekDigest {
  const byId = new Map(projects.map((p) => [p.id, p]))
  const resolve = (from: Date, to: Date) =>
    sessions.filter((s) => inRange(s.startedAt, from, to)).map((s) => resolveSession(s, byId))
  const thisWeek = resolve(week.start, week.end)
  const lastWeek = resolve(week.prevStart, week.start)
  const shares = new Map(projectShare(thisWeek).map((g) => [g.key, g]))
  const prevShares = new Map(projectShare(lastWeek).map((g) => [g.key, g]))
  const { byProject, loose } = splitWeekNotes(notes, week.start, week.end)

  const live = projects.filter((p) => !p.archived)
  const rows: ProjectWeek[] = live.map((p) => {
    const share = shares.get(p.id)
    const done = p.todos
      .filter(
        (t) => t.done && t.doneAt && inRange(new Date(t.doneAt).getTime(), week.start, week.end),
      )
      .sort((a, b) => (a.doneAt ?? '').localeCompare(b.doneAt ?? ''))
      .map((t) => ({ title: t.title || '未命名任务', at: format(new Date(t.doneAt!), 'M月d日') }))
    const due = p.todos
      .filter((t) => !t.done && t.endDate)
      .sort((a, b) => a.endDate.localeCompare(b.endDate))[0]
    return {
      id: p.id,
      name: p.title || '未命名项目',
      color: p.color,
      ...(p.folder ? { folder: p.folder } : {}),
      minutes: share?.minutes ?? 0,
      prevMinutes: prevShares.get(p.id)?.minutes ?? 0,
      topTasks: (share?.tasks ?? [])
        .filter((t) => t.key !== '__none')
        .slice(0, 4)
        .map((t) => ({ title: t.title, minutes: t.minutes })),
      done,
      notes: byProject.get(p.id) ?? [],
      nextDue: due ? { title: due.title || '未命名任务', date: due.endDate } : null,
    }
  })
  const active = (r: ProjectWeek) => r.minutes > 0 || r.done.length > 0 || r.notes.length > 0
  const order = new Map(rows.map((r, i) => [r.id, i]))
  rows.sort(
    (a, b) =>
      Number(active(b)) - Number(active(a)) ||
      b.minutes - a.minutes ||
      b.done.length - a.done.length ||
      order.get(a.id)! - order.get(b.id)!,
  )

  const liveIds = new Set(live.map((p) => p.id))
  const otherKeys = [...new Set([...shares.keys(), ...prevShares.keys()])].filter(
    (k) => !liveIds.has(k),
  )
  const others = otherKeys
    .map((k) => ({
      name: (shares.get(k) ?? prevShares.get(k))!.name,
      minutes: shares.get(k)?.minutes ?? 0,
      prevMinutes: prevShares.get(k)?.minutes ?? 0,
    }))
    .sort((a, b) => b.minutes - a.minutes || b.prevMinutes - a.prevMinutes)

  const sum = (list: { minutes: number }[]) => list.reduce((n, r) => n + r.minutes, 0)
  return {
    projects: rows,
    others,
    looseNotes: loose,
    totalMinutes: sum(thisWeek),
    prevTotalMinutes: sum(lastWeek),
  }
}

/** 两周内到期（含已逾期）的未完成任务，按日期排列。归档项目不计，未加入项目的只写任务名。 */
export function dueDigest(
  { projects, inbox }: Pick<AppState, 'projects' | 'inbox'>,
  now: Date,
): string[] {
  const today = format(now, 'yyyy-MM-dd')
  const horizon = format(addDays(now, 14), 'yyyy-MM-dd')
  const due: { date: string; line: string }[] = []
  for (const { project, todo: t } of visibleTodos({ projects, inbox })) {
    if (t.done || !t.endDate || t.endDate > horizon) continue
    const owner = project ? `${project.title || '未命名项目'}：` : ''
    due.push({
      date: t.endDate,
      line: `${owner}${t.title || '未命名任务'}，截止 ${t.endDate}${t.endDate < today ? '（已逾期）' : ''}`,
    })
  }
  return due.sort((a, b) => a.date.localeCompare(b.date)).map((d) => d.line)
}

/** 本周的笔记条数，以及发送到 Claude Code 的提示词按目录统计。 */
export function notesDigest(
  notes: NoteEntry[],
  start: Date,
  end: Date,
): { count: number; sent: string[] } {
  const startIso = format(start, 'yyyy-MM-dd')
  const endIso = format(end, 'yyyy-MM-dd')
  const week = notes.filter((n) => n.date >= startIso && n.date < endIso && n.text.trim())
  const perFolder = new Map<string, number>()
  for (const n of notes) {
    for (const s of n.sent ?? []) {
      if (s.at < start.getTime() || s.at >= end.getTime()) continue
      const key = s.folder ? folderName(s.folder) : '未指定目录'
      perFolder.set(key, (perFolder.get(key) ?? 0) + 1)
    }
  }
  return {
    count: week.length,
    sent: [...perFolder.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v} 次`),
  }
}
