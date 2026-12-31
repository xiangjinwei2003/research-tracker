import type { AppState, Project, Todo } from './types'

/**
 * 浏览器为 苹果日历订阅上传的内容。只包含白名单字段，备注、优先级等其他数据不会离开本机。
 *
 * 由 Vercel 函数（api/）在运行时导入，因此本文件只能导入类型：Node ESM 无法解析不带扩展名的路径或 `@/` 路径。
 */
export interface CalendarTodo {
  id: string
  /** 未加入项目的任务为 ''，下面的 project 也为 ''。 */
  projectId: string
  /** 项目标题。 */
  project: string
  title: string
  /** YYYY-MM-DD，任务没有截止日期时为 ''。 */
  due: string
  done: boolean
}

export interface CalendarSnapshot {
  v: 1
  todos: CalendarTodo[]
}

/** 只保留日历会显示的内容：未完成且有截止日期的任务，所属项目未归档或未加入项目（与应用内日历视图一致）。存储的数据更少，并且不影响日历的编辑会使快照保持不变，客户端因此可以跳过上传。 */
export function buildSnapshot({
  projects,
  inbox,
}: Pick<AppState, 'projects' | 'inbox'>): CalendarSnapshot {
  const out: CalendarTodo[] = []
  const push = (todos: Todo[], project: Project | null) => {
    for (const t of todos) {
      if (t.done || !t.endDate) continue
      out.push({
        id: t.id,
        projectId: project?.id ?? '',
        project: project?.title ?? '',
        title: t.title,
        due: t.endDate,
        done: t.done,
      })
    }
  }
  for (const p of projects) if (!p.archived) push(p.todos, p)
  push(inbox, null)
  return { v: 1, todos: out }
}

/** 服务端对上传内容的校验。把白名单字段复制到新对象中，任何不符合预期的结构都会被拒绝并给出原因。 */
export function parseSnapshot(
  raw: unknown,
): { ok: true; snapshot: CalendarSnapshot } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'body is not an object' }
  const obj = raw as Record<string, unknown>
  if (obj.v !== 1) return { ok: false, reason: 'unsupported snapshot version' }
  if (!Array.isArray(obj.todos)) return { ok: false, reason: 'todos is not an array' }
  const todos: CalendarTodo[] = []
  for (const [i, item] of obj.todos.entries()) {
    if (!item || typeof item !== 'object')
      return { ok: false, reason: `todos[${i}] is not an object` }
    const t = item as Record<string, unknown>
    for (const k of ['id', 'projectId', 'project', 'title', 'due'] as const) {
      if (typeof t[k] !== 'string') return { ok: false, reason: `todos[${i}].${k} is not a string` }
    }
    if (typeof t.done !== 'boolean')
      return { ok: false, reason: `todos[${i}].done is not a boolean` }
    todos.push({
      id: t.id as string,
      projectId: t.projectId as string,
      project: t.project as string,
      title: t.title as string,
      due: t.due as string,
      done: t.done,
    })
  }
  return { ok: true, snapshot: { v: 1, todos } }
}
