import { format } from 'date-fns'
import {
  REVIEW_PROBLEMS_MAX,
  REVIEW_PROBLEM_CHARS,
  type AppState,
  type MentorReview,
} from '@/data/types'
import {
  readPlanFolder,
  repoCommits,
  scanChanges,
  sizeText,
  workspaceRoots,
  type ChangeScan,
  type CommitSummary,
  type PlanFolder,
} from '@/platform/workspace'
import { weekSessions, type SessionSummary } from '@/platform/codeTranscripts'
import { folderName } from '@/platform/claudeLink'
import {
  dueDigest,
  hoursOf,
  notesDigest,
  weekDigest,
  type ProjectWeek,
  type WeekDigest,
} from './weekDigest'

/**
 * 评估的索引（第 3.2 节）：gatherEvidence 调用 platform 汇总过去 7 天的材料，不用模型；
 * formatEvidence 是纯函数，把材料写成各节文字，每节有字数上限。
 */

export interface Evidence {
  now: Date
  from: Date
  plan: PlanFolder
  /** 本应用里保存的评估，新的在前。 */
  reviews: MentorReview[]
  tracker: { digest: WeekDigest; due: string[]; notes: { count: number; sent: string[] } }
  scan: ChangeScan
  /** 各仓库的提交，以仓库相对工作区根目录的路径为键（见 scan.repos）。 */
  commits: Record<string, CommitSummary>
  sessions: SessionSummary[]
}

export type TrackerData = Pick<AppState, 'projects' | 'sessions' | 'notes' | 'reviews'>

/** 汇总 from 到 now 的材料。planDir 是设置里的申请计划目录（没有时自动查找）。 */
export async function gatherEvidence(i: {
  now: Date
  from: Date
  store: TrackerData
  planDir?: string
  signal?: AbortSignal
}): Promise<Evidence> {
  const { now, from, store } = i
  const span = now.getTime() - from.getTime()
  const range = { start: from, end: now, prevStart: new Date(from.getTime() - span) }
  const sinceMs = from.getTime()
  const roots = await workspaceRoots()
  const opts = { signal: i.signal }
  // 仓库由扫描找到，提交要等扫描结束后再读。
  const scanAndCommits = async () => {
    const scan = await scanChanges(sinceMs, roots, opts)
    return { scan, commits: await repoCommits(sinceMs, scan.repos, roots, opts) }
  }
  const [plan, { scan, commits }, sessions] = await Promise.all([
    readPlanFolder(i.planDir, roots),
    scanAndCommits(),
    weekSessions(sinceMs, roots, opts),
  ])
  return {
    now,
    from,
    plan,
    reviews: store.reviews,
    tracker: {
      digest: weekDigest(store.projects, store.sessions, store.notes, range),
      due: dueDigest(store.projects, now),
      notes: notesDigest(store.notes, from, now),
    },
    scan,
    commits,
    sessions,
  }
}

/** 改动文件数、提交次数、会话数，存进评估的依据。 */
export function evidenceCounts(e: Evidence): {
  changedFiles: number
  commits: number
  sessions: number
} {
  return {
    changedFiles:
      e.scan.changes.projects.reduce((n, p) => n + p.changed, 0) + e.scan.changes.rootFiles.length,
    commits: Object.values(e.commits).reduce((n, c) => n + (c.ok ? c.total : 0), 0),
    sessions: e.sessions.length,
  }
}

/** 汇总时的问题，存进评估让用户看到：扫描的问题与提交读取失败，最多 20 条，每条最多 200 字。 */
export function evidenceProblems(e: Evidence): string[] {
  const commitFailures = Object.entries(e.commits).flatMap(([repo, c]) =>
    c.ok ? [] : [`${repo === '.' ? '工作区根目录' : `${repo} `}的提交读取失败：${c.reason}`],
  )
  return [...e.scan.problems, ...commitFailures]
    .slice(0, REVIEW_PROBLEMS_MAX)
    .map((p) => p.slice(0, REVIEW_PROBLEM_CHARS))
}

export const CUT = '（以下截断）'

/** 超过 max 字时截断，末尾写「（以下截断）」。 */
export function clipChars(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}\n${CUT}` : text
}

export const SECTION_LIMITS = {
  role: 3_000,
  state: 6_000,
  weekly: 4_000,
  lastResult: 6_000,
  lastThread: 4_000,
  olderUserTurns: 3_000,
  tracker: 8_000,
  workspace: 20_000,
  sessions: 12_000,
} as const

const OLDER_MAX = 8
const FIRST_INPUT_CHARS = 160

const md = (d: Date | number) => format(d, 'M月d日')
const mdhm = (d: Date | number) => format(d, 'M月d日 HH:mm')

/** 「## 申请计划」一节，回复评估时也用。 */
export function planSection(plan: PlanFolder): string {
  const head = '## 申请计划'
  if (plan.kind === 'none') return `${head}\n工作区第一层没有含 当前状态.md 的目录，没有申请计划。`
  if (plan.kind === 'ambiguous')
    return `${head}\n工作区第一层有 ${plan.candidates} 个含 当前状态.md 的目录，设置里没有指定申请计划目录，没有读取。`
  const role = !plan.agents
    ? '目录里没有 AGENTS.md'
    : plan.role === null
      ? 'AGENTS.md 里没有「## 角色」一节'
      : clipChars(plan.role, SECTION_LIMITS.role)
  return [
    head,
    `目录：${plan.name}`,
    '### 角色（AGENTS.md）',
    role,
    `### 当前状态.md（最后修改 ${format(plan.stateModifiedMs, 'yyyy年M月d日')}）`,
    clipChars(plan.state.trim(), SECTION_LIMITS.state),
    plan.review ? `### 最新周报 reviews/${plan.review.name}` : '### 最新周报',
    plan.review ? clipChars(plan.review.text.trim(), SECTION_LIMITS.weekly) : '没有',
  ].join('\n')
}

function lastReviewSection(reviews: MentorReview[]): string {
  const head = '## 上次评估'
  const [last, ...older] = reviews
  if (!last) return `${head}\n没有上次评估。`
  const thread = last.thread
    .map((t) => `[${t.role === 'user' ? '我' : '导师'} ${mdhm(new Date(t.at))}] ${t.text}`)
    .join('\n')
  // 用户在更早的评估下说明的情况（第 5.1 节判断方法第 7 条），新的在前。
  const olderTurns = older
    .flatMap((r) => r.thread.filter((t) => t.role === 'user'))
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .map((t) => `[${mdhm(new Date(t.at))}] ${t.text}`)
    .join('\n')
  const olderLines = older
    .slice(0, OLDER_MAX)
    .map(
      (r) =>
        `${md(new Date(r.createdAt))} ${r.result.status ?? '无状态'} ${r.result.verdict.replace(/\s+/g, ' ')}`,
    )
  return [
    head,
    `评估范围：${md(new Date(last.from))} 至 ${md(new Date(last.createdAt))}`,
    '结果：',
    clipChars(JSON.stringify(last.result), SECTION_LIMITS.lastResult),
    '之后的对话：',
    thread ? clipChars(thread, SECTION_LIMITS.lastThread) : '没有',
    ...(olderTurns
      ? ['更早的对话里用户说过的话：', clipChars(olderTurns, SECTION_LIMITS.olderUserTurns)]
      : []),
    ...(olderLines.length ? ['更早的评估：', ...olderLines] : []),
  ].join('\n')
}

function trackerProject(p: ProjectWeek): string {
  const name = p.folder ? `${p.name}（目录 ${folderName(p.folder)}）` : p.name
  const tasks = p.topTasks.map((t) => `${t.title} ${hoursOf(t.minutes)} 小时`).join('，')
  return [
    `### ${name}`,
    `专注：这 7 天 ${hoursOf(p.minutes)} 小时，之前 7 天 ${hoursOf(p.prevMinutes)} 小时${tasks ? `；任务：${tasks}` : ''}`,
    `完成：${p.done.length ? p.done.map((d) => `${d.title}（${d.at}）`).join('；') : '无'}`,
    `笔记：${p.notes.length ? `\n${p.notes.join('\n')}` : '无'}`,
    `下一个截止：${p.nextDue ? `${p.nextDue.title}，${p.nextDue.date}` : '无'}`,
  ].join('\n')
}

function trackerSection(e: Evidence): string {
  const { digest: d, due, notes } = e.tracker
  const active = d.projects.filter((p) => p.minutes > 0 || p.done.length || p.notes.length)
  const idle = d.projects.filter((p) => !active.includes(p)).map((p) => p.name)
  const others = d.others.map(
    (o) => `${o.name} ${hoursOf(o.minutes)} 小时（之前 7 天 ${hoursOf(o.prevMinutes)} 小时）`,
  )
  const body = [
    `范围：${mdhm(e.from)} 至 ${mdhm(e.now)}，对比的是再之前 7 天。`,
    `专注合计：这 7 天 ${hoursOf(d.totalMinutes)} 小时，之前 7 天 ${hoursOf(d.prevTotalMinutes)} 小时。`,
    `不属于项目的专注：${others.length ? others.join('；') : '无'}`,
    '两周内到期或已逾期的未完成任务：',
    due.length ? due.join('\n') : '无',
    `这 7 天的笔记 ${notes.count} 条；发送到 Claude Code 的提示词：${notes.sent.length ? notes.sent.join('，') : '无'}`,
    '没有关联项目的笔记：',
    d.looseNotes.length ? d.looseNotes.join('\n') : '无',
    ...active.map(trackerProject),
    `这 7 天没有记录的项目：${idle.length ? idle.join('、') : '无'}`,
  ].join('\n')
  return `## Research Tracker 记录\n${clipChars(body, SECTION_LIMITS.tracker)}`
}

const fileLine = (f: { path: string; mtimeMs: number; size: number }) =>
  `- ${f.path}  ${format(f.mtimeMs, 'M-d HH:mm')}  ${sizeText(f.size)}`

/** 仓库所属的项目：仓库路径等于项目名或以「项目名/」开头；不属于任何项目时为 null。 */
export function repoProject(repo: string, projects: string[]): string | null {
  return projects.find((p) => repo === p || repo.startsWith(`${p}/`)) ?? null
}

/** 一组仓库的提交：项目根目录的仓库写「提交：」，其他仓库写「提交（仓库路径）：」。 */
function commitLines(repos: string[], e: Evidence, project: string | null): string[] {
  return repos.flatMap((repo) => {
    const c = e.commits[repo]
    if (!c) return []
    const label = repo === project ? '提交' : `提交（${repo}）`
    if (!c.ok) return [`${label}：读取失败，${c.reason}`]
    if (!c.lines.length) return []
    return [
      `${label}：`,
      ...c.lines.map((l) => `- ${l}`),
      ...(c.total > c.lines.length ? [`（另有 ${c.total - c.lines.length} 条提交）`] : []),
    ]
  })
}

/** 有提交或读取失败的仓库。 */
const reportable = (e: Evidence, repo: string) => {
  const c = e.commits[repo]
  return !!c && (!c.ok || c.total > 0)
}

function workspaceSection(e: Evidence): string {
  const { changes, projects, repos, problems } = e.scan
  const byName = new Map(changes.projects.map((p) => [p.name, p]))
  const reposOf = new Map<string, string[]>()
  const orphanRepos: string[] = []
  for (const repo of repos) {
    const owner = repoProject(repo, projects)
    if (owner) reposOf.set(owner, [...(reposOf.get(owner) ?? []), repo])
    else orphanRepos.push(repo)
  }
  const commitTotal = (list: string[]) =>
    list.reduce((n, r) => {
      const c = e.commits[r]
      return n + (c?.ok ? c.total : 0)
    }, 0)
  const touched = projects.filter(
    (name) => byName.has(name) || (reposOf.get(name) ?? []).some((r) => reportable(e, r)),
  )
  // 改动多的在前；只有提交的排在后面
  touched.sort((a, b) => (byName.get(b)?.changed ?? 0) - (byName.get(a)?.changed ?? 0))
  const counts = evidenceCounts(e)
  const blocks = touched.map((name) => {
    const p = byName.get(name)
    const own = reposOf.get(name) ?? []
    const lines = [`### ${name}：改动文件 ${p?.changed ?? 0} 个，提交 ${commitTotal(own)} 次`]
    if (p?.docs.length) {
      lines.push('文档：', ...p.docs.map(fileLine))
      if (p.docsTotal > p.docs.length)
        lines.push(`（另有 ${p.docsTotal - p.docs.length} 个文档未列出）`)
    }
    if (p?.others.length)
      lines.push(`其他文件：${p.others.map((o) => `${o.ext} ${o.count}`).join('，')}`)
    lines.push(...commitLines(own, e, name))
    return lines.join('\n')
  })
  const orphans = orphanRepos.filter((r) => reportable(e, r))
  const idle = projects.filter((name) => !touched.includes(name))
  const body = [
    `范围：${mdhm(e.from)} 至 ${mdhm(e.now)}。项目 ${projects.length} 个，有改动的 ${touched.length} 个，改动文件 ${counts.changedFiles} 个；git 仓库 ${repos.length} 个，提交 ${counts.commits} 次。`,
    ...blocks,
    ...(orphans.length
      ? [
          [
            `### 不属于任何项目的仓库：提交 ${commitTotal(orphans)} 次`,
            ...commitLines(orphans, e, null),
          ].join('\n'),
        ]
      : []),
    ...(changes.rootFiles.length
      ? [['### 根目录的文件', ...changes.rootFiles.map(fileLine)].join('\n')]
      : []),
    `没有改动的项目：${idle.length ? idle.join('、') : '无'}`,
    ...(problems.length ? [`扫描时的问题：${problems.join('；')}`] : []),
  ].join('\n')
  return `## 工作区改动\n${clipChars(body, SECTION_LIMITS.workspace)}`
}

function sessionsSection(e: Evidence): string {
  const groups = new Map<string, SessionSummary[]>()
  for (const s of e.sessions) groups.set(s.project, [...(groups.get(s.project) ?? []), s])
  const ordered = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)
  const body = [
    `这 7 天有用户输入的会话 ${e.sessions.length} 个。`,
    ...ordered.map(([project, list]) =>
      [
        `### ${project}（${list.length} 个）`,
        ...list.map((s) => {
          const first = s.first.replace(/\s+/g, ' ').trim()
          return `- ${md(s.firstAt)} ${s.title ?? '无标题'}（输入 ${s.count} 次）id：${s.id}\n  第一条：${first.length > FIRST_INPUT_CHARS ? `${first.slice(0, FIRST_INPUT_CHARS)}……` : first}`
        }),
      ].join('\n'),
    ),
  ].join('\n')
  return `## Claude Code 会话\n${clipChars(body, SECTION_LIMITS.sessions)}`
}

/** 索引的各节，按第 3.2 节的顺序，每节以「## 」开头。 */
export function evidenceSections(e: Evidence): string[] {
  return [
    planSection(e.plan),
    lastReviewSection(e.reviews),
    trackerSection(e),
    workspaceSection(e),
    sessionsSection(e),
  ]
}

export function formatEvidence(e: Evidence): string {
  return evidenceSections(e).join('\n\n')
}
