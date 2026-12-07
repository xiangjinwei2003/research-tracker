import type {
  Project,
  Todo,
  Collaborator,
  AppState,
  StageDef,
  Venue,
  FocusSession,
  ActiveTimer,
  NoteEntry,
  NoteSent,
  MentorResult,
  MentorReview,
  MentorTurn,
} from './types'
import {
  defaultStages,
  PROJECT_COLOR_PRESETS,
  LEGACY_PROJECT_COLOR_PRESETS,
  OKLCH_PROJECT_COLOR_PRESETS,
  PROJECT_TAG_ORDER,
  NOTE_MAX_LEVEL,
  REVIEW_KEEP,
  REVIEW_READS_MAX,
  REVIEW_PROBLEMS_MAX,
  REVIEW_PROBLEM_CHARS,
  REVIEW_STATUSES,
  CHECK_STATUSES,
} from './types'
import { uid } from '@/shared/lib/id'
import { today } from '@/shared/lib/date'

export const SCHEMA_VERSION = 13

const COLOR_FN = /^(oklch|oklab|lab|lch|rgb|rgba|hsl|hsla|hwb|color)\(/i
const COLOR_BAD = /url\s*\(|image\s*\(|image-set\s*\(|-moz-binding/i

/** 只保留单个具体颜色，丢弃 CSS `url()` 和多层叠加。 */
export function sanitizeColor(v: unknown, fallback = ''): string {
  if (typeof v !== 'string') return fallback
  const s = v
    .trim()
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\[0-9a-fA-F]{1,6}\s?|\\./g, '')
    .trim()
  if (!s) return fallback
  if (COLOR_BAD.test(s)) return fallback
  if (/^[a-z]+$/i.test(s)) return s
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s
  if (COLOR_FN.test(s) && s.endsWith(')') && s.indexOf(')') === s.lastIndexOf(')')) return s
  return fallback
}

function asStr(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback
}

function stamp(): string {
  return new Date().toISOString()
}

function normalizeStage(raw: unknown): StageDef {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const name = asStr(s.name, '未命名阶段')
  return {
    id: asStr(s.id, '') || uid(),
    name,
    shortLabel: asStr(s.shortLabel, name),
    color: sanitizeColor(s.color, 'oklch(0.70 0.02 250)'),
  }
}

function normalizeTodo(raw: unknown, validIds: Set<string>, projectStage: string): Todo {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const todo: Todo = {
    id: asStr(t.id, '') || uid(),
    title: asStr(t.title, ''),
    endDate: asStr(t.endDate, ''),
    done: !!t.done,
    stage: typeof t.stage === 'string' && validIds.has(t.stage) ? t.stage : projectStage,
  }
  if (t.priority === 'high' || t.priority === 'normal' || t.priority === 'low')
    todo.priority = t.priority
  if (t.pending) todo.pending = true
  if (typeof t.notes === 'string') todo.notes = t.notes
  if (todo.done && typeof t.doneAt === 'string' && t.doneAt) todo.doneAt = t.doneAt
  return todo
}

function normalizeCollaborator(raw: unknown): Collaborator {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const role = c.role
  return {
    id: asStr(c.id, '') || uid(),
    name: asStr(c.name, ''),
    role:
      role === 'advisor' || role === 'coauthor' || role === 'student' || role === 'other'
        ? role
        : 'coauthor',
    waitingFor: asStr(c.waitingFor, ''),
  }
}

function normalizeVenue(raw: unknown): Venue | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const v = raw as Record<string, unknown>
  const venue: Venue = { name: asStr(v.name, ''), deadline: asStr(v.deadline, '') }
  if (typeof v.rebuttalAt === 'string') venue.rebuttalAt = v.rebuttalAt
  return venue
}

export function normalizeProject(raw: unknown): Project {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>

  const stages: StageDef[] =
    Array.isArray(p.stages) && p.stages.length > 0 ? p.stages.map(normalizeStage) : defaultStages()
  const validIds = new Set(stages.map((s) => s.id))
  const fallbackStage = stages[0].id
  const projectStage =
    typeof p.stage === 'string' && validIds.has(p.stage) ? p.stage : fallbackStage

  const rawTodos: unknown[] =
    Array.isArray(p.todos) && p.todos.length > 0
      ? p.todos
      : Array.isArray(p.milestones)
        ? p.milestones
        : []
  const todos = rawTodos.map((t) => normalizeTodo(t, validIds, projectStage))

  const now = stamp()
  const tags = Array.isArray(p.tags)
    ? PROJECT_TAG_ORDER.filter((tag) => (p.tags as unknown[]).includes(tag))
    : []
  return {
    id: asStr(p.id, '') || uid(),
    title: asStr(p.title, ''),
    description: asStr(p.description, ''),
    ...(tags.length ? { tags } : {}),
    color: sanitizeColor(p.color, ''),
    stage: projectStage,
    stages,
    startDate: asStr(p.startDate, today()),
    venue: normalizeVenue(p.venue),
    collaborators: Array.isArray(p.collaborators) ? p.collaborators.map(normalizeCollaborator) : [],
    todos,
    notes: asStr(p.notes, ''),
    archived: !!p.archived,
    ...(typeof p.folder === 'string' && p.folder.trim() ? { folder: p.folder.trim() } : {}),
    createdAt: asStr(p.createdAt, now),
    updatedAt: asStr(p.updatedAt, now),
  }
}

export function withDefaultColors(projects: Project[]): Project[] {
  return projects.map((p, i) =>
    p.color ? p : { ...p, color: PROJECT_COLOR_PRESETS[i % PROJECT_COLOR_PRESETS.length] },
  )
}

/** 仅当项目颜色等于该下标上旧的自动分配色时才改写。 */
export function respreadAutoColors(projects: Project[]): Project[] {
  const n = LEGACY_PROJECT_COLOR_PRESETS.length
  return projects.map((p, i) =>
    p.color === LEGACY_PROJECT_COLOR_PRESETS[i % n]
      ? { ...p, color: PROJECT_COLOR_PRESETS[i % PROJECT_COLOR_PRESETS.length] }
      : p,
  )
}

/** 版本 11 之前的 oklch 预设色换成同一下标的 Radix 第 9 阶，色相不变；手动设置的其他颜色不动。 */
export function toRadixPresetColors(projects: Project[]): Project[] {
  return projects.map((p) => {
    const k = OKLCH_PROJECT_COLOR_PRESETS.indexOf(p.color)
    return k >= 0 ? { ...p, color: PROJECT_COLOR_PRESETS[k] } : p
  })
}

/**
 * 按数据写入时的版本迁移项目颜色，读取存储时调用。
 * 导入文件只做按颜色值的转换（toRadixPresetColors）：文件里项目的顺序不一定是当初自动分配颜色的顺序，
 * 按下标重新分配（respreadAutoColors）会改掉手动选的颜色。
 */
export function migrateProjectColors(projects: Project[], fromVersion: number): Project[] {
  let next = projects
  if (fromVersion < 6) next = respreadAutoColors(next)
  if (fromVersion < 11) next = toRadixPresetColors(next)
  return next
}

/** `Date` 能表示的最大时刻。再增加 1 毫秒会使 `format` 抛出异常。 */
const MAX_DATE_MS = 8_640_000_000_000_000

function clockMs(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= MAX_DATE_MS
    ? value
    : NaN
}

export function normalizeSession(raw: unknown): FocusSession | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const startedAt = clockMs(s.startedAt)
  const endedAt = clockMs(s.endedAt)
  const plannedMin =
    typeof s.plannedMin === 'number' && Number.isFinite(s.plannedMin) ? s.plannedMin : NaN
  if (!(startedAt > 0) || !(endedAt > startedAt) || !(plannedMin > 0)) return null
  const session: FocusSession = {
    id: asStr(s.id, '') || uid(),
    plannedMin,
    startedAt,
    endedAt,
    completed: !!s.completed,
  }
  if (s.manual === true) session.manual = true
  if (session.manual && s.untimed === true) session.untimed = true
  if (typeof s.label === 'string' && s.label.trim()) session.label = s.label.trim()
  if (typeof s.note === 'string' && s.note.trim()) session.note = s.note.trim()
  if (typeof s.projectId === 'string') session.projectId = s.projectId
  if (typeof s.todoId === 'string') session.todoId = s.todoId
  if (typeof s.projectTitle === 'string') session.projectTitle = s.projectTitle
  if (typeof s.todoTitle === 'string') session.todoTitle = s.todoTitle
  const color = sanitizeColor(s.color, '')
  if (color) session.color = color
  return session
}

export function normalizeActiveTimer(raw: unknown): ActiveTimer | null {
  if (!raw || typeof raw !== 'object') return null
  const t = raw as Record<string, unknown>
  const startedAt = clockMs(t.startedAt)
  const plannedMin =
    typeof t.plannedMin === 'number' && Number.isFinite(t.plannedMin) ? t.plannedMin : NaN
  if (!(startedAt > 0) || !(plannedMin > 0)) return null
  const timer: ActiveTimer = { startedAt, plannedMin }
  if (typeof t.projectId === 'string') timer.projectId = t.projectId
  if (typeof t.todoId === 'string') timer.todoId = t.todoId
  if (typeof t.projectTitle === 'string') timer.projectTitle = t.projectTitle
  if (typeof t.todoTitle === 'string') timer.todoTitle = t.todoTitle
  const color = sanitizeColor(t.color, '')
  if (color) timer.color = color
  return timer
}

export function normalizeSessions(raw: unknown): FocusSession[] {
  if (!Array.isArray(raw)) return []
  return raw.map(normalizeSession).filter((s): s is FocusSession => s !== null)
}

/**
 * 版本小于 13 的补记里，过去日子的记录一律从当天 0 点开始写入，没有真实时刻；之后的补记由用户填写结束时间。
 * 迁移时把从本地 0 点整开始的补记标为 untimed。恰好从 0 点开始的真实补记无法与之区分，也会被标上。
 */
function sessionsOf(raw: unknown, version: number): FocusSession[] {
  const sessions = normalizeSessions(raw)
  if (version >= 13) return sessions
  return sessions.map((s) => {
    if (!s.manual) return s
    const d = new Date(s.startedAt)
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    return s.startedAt === midnight ? { ...s, untimed: true } : s
  })
}

const NOTE_DATE = /^\d{4}-\d{2}-\d{2}$/

function normalizeNoteSent(raw: unknown): NoteSent | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const at = clockMs(s.at)
  if (!(at > 0) || typeof s.folder !== 'string' || typeof s.prompt !== 'string') return null
  const sent: NoteSent = { at, folder: s.folder, prompt: s.prompt }
  if (typeof s.sessionId === 'string' && s.sessionId) sent.sessionId = s.sessionId
  return sent
}

/** 只拷贝已知字段；日期不合法时归到今天，缩进夹在 0 到 NOTE_MAX_LEVEL。 */
export function normalizeNote(raw: unknown): NoteEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const n = raw as Record<string, unknown>
  const now = stamp()
  const level = typeof n.level === 'number' && Number.isFinite(n.level) ? Math.trunc(n.level) : 0
  const note: NoteEntry = {
    id: asStr(n.id, '') || uid(),
    date: typeof n.date === 'string' && NOTE_DATE.test(n.date) ? n.date : today(),
    text: asStr(n.text, ''),
    level: Math.min(NOTE_MAX_LEVEL, Math.max(0, level)),
    createdAt: asStr(n.createdAt, now),
    updatedAt: asStr(n.updatedAt, now),
  }
  if (typeof n.projectId === 'string' && n.projectId) {
    note.projectId = n.projectId
    if (typeof n.todoId === 'string' && n.todoId) note.todoId = n.todoId
  }
  const sent = Array.isArray(n.sent)
    ? n.sent.map(normalizeNoteSent).filter((x): x is NoteSent => x !== null)
    : []
  if (sent.length) note.sent = sent
  return note
}

/** 重复的 id 换成新 id（手工改过的文件可能出现），否则同 id 的两条会被一起改写、一起删除。 */
export function normalizeNotes(raw: unknown): NoteEntry[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw
    .map(normalizeNote)
    .filter((n): n is NoteEntry => n !== null)
    .map((n) => {
      const note = seen.has(n.id) ? { ...n, id: uid() } : n
      seen.add(note.id)
      return note
    })
}

function strOf(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function hoursOf(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null
}

const objects = (v: unknown): Record<string, unknown>[] =>
  (Array.isArray(v) ? v : []).filter(
    (x): x is Record<string, unknown> => !!x && typeof x === 'object',
  )

const strings = (v: unknown): string[] =>
  (Array.isArray(v) ? v : []).filter((q): q is string => typeof q === 'string')

/** 保存的评估结果：verdict 不是字符串时整条不要；状态不在取值之内时为 null，核对状态不在取值之内的行丢弃。 */
export function normalizeMentorResult(raw: unknown): MentorResult | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.verdict !== 'string') return null
  return {
    status: (REVIEW_STATUSES as readonly unknown[]).includes(r.status)
      ? (r.status as MentorResult['status'])
      : null,
    verdict: r.verdict,
    issues: objects(r.issues).map((x) => ({
      problem: strOf(x.problem),
      impact: strOf(x.impact),
      advice: strOf(x.advice),
    })),
    next: objects(r.next).map((x) => ({
      task: strOf(x.task),
      deliverable: strOf(x.deliverable),
      hours: hoursOf(x.hours),
    })),
    checks: objects(r.checks)
      .filter((x) => (CHECK_STATUSES as readonly unknown[]).includes(x.status))
      .map((x) => ({
        item: strOf(x.item),
        status: x.status as MentorResult['checks'][number]['status'],
        note: strOf(x.note),
      })),
    learning: strOf(r.learning),
    gaps: objects(r.gaps).map((x) => ({
      area: strOf(x.area),
      now: strOf(x.now),
      needed: strOf(x.needed),
      next: strOf(x.next),
    })),
    questions: strings(r.questions),
  }
}

function normalizeTurns(raw: unknown): MentorTurn[] {
  return objects(raw)
    .filter((x) => (x.role === 'user' || x.role === 'mentor') && typeof x.text === 'string')
    .map((x) => ({
      role: x.role as MentorTurn['role'],
      text: x.text as string,
      at: asStr(x.at, ''),
    }))
}

const count = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined

/** 保存的评估：结果不完整的整条丢弃，最多保留 REVIEW_KEEP 条。 */
export function normalizeReviews(raw: unknown): MentorReview[] {
  const out: MentorReview[] = []
  for (const a of objects(raw)) {
    const result = normalizeMentorResult(a.result)
    if (!result) continue
    const src = (a.sources && typeof a.sources === 'object' ? a.sources : {}) as Record<
      string,
      unknown
    >
    const changedFiles = count(src.changedFiles)
    const commits = count(src.commits)
    const sessions = count(src.sessions)
    out.push({
      id: asStr(a.id, '') || uid(),
      createdAt: asStr(a.createdAt, stamp()),
      from: asStr(a.from, ''),
      model: typeof a.model === 'string' && a.model ? a.model : null,
      tier: asStr(a.tier, ''),
      sources: {
        planDir: typeof src.planDir === 'string' && src.planDir ? src.planDir : null,
        ...(changedFiles !== undefined ? { changedFiles } : {}),
        ...(commits !== undefined ? { commits } : {}),
        ...(sessions !== undefined ? { sessions } : {}),
        reads: strings(src.reads).slice(0, REVIEW_READS_MAX),
        // Schema 12 的早期记录没有这个字段，为空数组。
        problems: strings(src.problems)
          .slice(0, REVIEW_PROBLEMS_MAX)
          .map((p) => p.slice(0, REVIEW_PROBLEM_CHARS)),
      },
      result,
      thread: normalizeTurns(a.thread),
    })
    if (out.length === REVIEW_KEEP) break
  }
  return out
}

const DAY_MS = 24 * 60 * 60 * 1000

/** 旧点评的评估范围开始：weekStart 当天 00:00（本地时间）；没有时取 createdAt 往前 7 天。 */
function legacyFrom(weekStart: unknown, createdAt: string): string {
  if (typeof weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    const [y, m, d] = weekStart.split('-').map(Number)
    return new Date(y, m - 1, d).toISOString()
  }
  const end = new Date(createdAt).getTime()
  return Number.isFinite(end) ? new Date(end - 7 * DAY_MS).toISOString() : ''
}

/** 旧点评核对状态到新取值；「未确认」等其他取值返回 null，那一行丢弃。 */
function legacyCheckStatus(v: unknown): MentorResult['checks'][number]['status'] | null {
  if (v === '扫描看不到') return '看不到'
  return v === '完成' || v === '部分完成' || v === '未做' ? v : null
}

/**
 * Schema 9 至 11 的点评（analyses）迁移为评估：summary 转为 verdict，状态为 null；
 * 问题按字段对应，旧点评的各项目不迁移；对照安排转为核对，「未确认」的行丢弃；下周、距离目标为空，学习为空字符串。
 * 结构不完整（没有 summary 或 plan）的整条丢弃，与旧版的读取规则一致。
 */
export function migrateAnalyses(raw: unknown): MentorReview[] {
  const out: MentorReview[] = []
  for (const a of objects(raw)) {
    const r = (a.result && typeof a.result === 'object' ? a.result : null) as Record<
      string,
      unknown
    > | null
    if (!r || typeof r.summary !== 'string' || !Array.isArray(r.plan)) continue
    const src = (a.sources && typeof a.sources === 'object' ? a.sources : {}) as Record<
      string,
      unknown
    >
    const createdAt = asStr(a.createdAt, stamp())
    const commits = count(src.commits)
    out.push({
      id: asStr(a.id, '') || uid(),
      createdAt,
      from: legacyFrom(a.weekStart, createdAt),
      model: null,
      tier: asStr(a.tier, ''),
      sources: {
        planDir: null,
        ...(commits !== undefined ? { commits } : {}),
        reads: [],
        problems: [],
      },
      result: {
        status: null,
        verdict: r.summary,
        issues: objects(r.issues).map((x) => ({
          problem: strOf(x.phenomenon),
          impact: strOf(x.impact),
          advice: strOf(x.suggestion),
        })),
        next: [],
        checks: objects(r.plan).flatMap((x) => {
          const status = legacyCheckStatus(x.status)
          return status ? [{ item: strOf(x.item), status, note: strOf(x.note) }] : []
        }),
        learning: '',
        gaps: [],
        questions: strings(r.questions),
      },
      thread: [],
    })
    if (out.length === REVIEW_KEEP) break
  }
  return out
}

/** 版本小于 12 的数据从 analyses 迁移，之后读 reviews。 */
function reviewsOf(s: Record<string, unknown>, version: number): MentorReview[] {
  return version < 12 ? migrateAnalyses(s.analyses) : normalizeReviews(s.reviews)
}

export function normalizeState(raw: unknown): AppState {
  const s = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : undefined
  if (!s || !Array.isArray(s.projects)) {
    return { projects: [], sessions: [], notes: [], reviews: [], version: SCHEMA_VERSION }
  }
  const version = typeof s.version === 'number' ? s.version : SCHEMA_VERSION
  return {
    projects: withDefaultColors(s.projects.map(normalizeProject)),
    sessions: sessionsOf(s.sessions, version),
    notes: normalizeNotes(s.notes),
    reviews: reviewsOf(s, version),
    version,
  }
}

export function exportJSON(state: AppState): string {
  return JSON.stringify(state, null, 2)
}

export function importJSON(text: string): AppState {
  const parsed = JSON.parse(text)
  const inner =
    parsed &&
    typeof parsed === 'object' &&
    'state' in parsed &&
    parsed.state &&
    typeof parsed.state === 'object' &&
    Array.isArray((parsed.state as { projects?: unknown }).projects)
      ? (parsed.state as Record<string, unknown>)
      : parsed
  if (!inner || typeof inner !== 'object' || !Array.isArray(inner.projects)) {
    throw new Error('Invalid file: missing `projects` array')
  }
  const version = typeof inner.version === 'number' ? inner.version : SCHEMA_VERSION
  return {
    projects: (version < 11 ? toRadixPresetColors : (p: Project[]) => p)(
      withDefaultColors(inner.projects.map(normalizeProject)),
    ),
    sessions: sessionsOf(inner.sessions, version),
    notes: normalizeNotes(inner.notes),
    reviews: reviewsOf(inner as Record<string, unknown>, version),
    version,
  }
}
