import type { AppState, Project, Todo } from './types'

/** 任务和它所在的项目，未加入项目的 project 为 null。 */
export interface PlacedTodo {
  project: Project | null
  todo: Todo
}

type TodoHome = Pick<AppState, 'projects' | 'inbox'>

/**
 * 每个项目的任务索引。store 改动一个任务时只换掉它所在的项目对象，
 * 其余项目的索引按对象引用复用，每次改动只重建一个项目的部分。
 */
const byProject = new WeakMap<Project, Map<string, PlacedTodo>>()
const byInbox = new WeakMap<Todo[], Map<string, PlacedTodo>>()

function indexOf(todos: Todo[], project: Project | null): Map<string, PlacedTodo> {
  return new Map(todos.map((todo) => [todo.id, { project, todo }]))
}

function cached<K extends object>(
  cache: WeakMap<K, Map<string, PlacedTodo>>,
  key: K,
  build: () => Map<string, PlacedTodo>,
): Map<string, PlacedTodo> {
  let index = cache.get(key)
  if (!index) cache.set(key, (index = build()))
  return index
}

const projectIndex = (p: Project) => cached(byProject, p, () => indexOf(p.todos, p))
const inboxIndex = (inbox: Todo[]) => cached(byInbox, inbox, () => indexOf(inbox, null))

/** 首页与日历显示的任务：未归档项目里的，加上未加入项目的。含已完成的。 */
export function visibleTodos({ projects, inbox }: TodoHome): PlacedTodo[] {
  const out: PlacedTodo[] = []
  for (const p of projects) if (!p.archived) out.push(...projectIndex(p).values())
  out.push(...inboxIndex(inbox).values())
  return out
}

/**
 * 按 id 找任务及其所在的项目，也找未加入项目的任务。任务 id 全局唯一，调用方不需要知道它属于哪个项目。
 * 任务与项目都没有改动时返回同一个对象，可以直接作 useStore 的选择器。
 */
export function findTodo({ projects, inbox }: TodoHome, todoId: string): PlacedTodo | null {
  for (const p of projects) {
    const hit = projectIndex(p).get(todoId)
    if (hit) return hit
  }
  return inboxIndex(inbox).get(todoId) ?? null
}

/** 逾期的在前，其余按截止日期，没有日期的排最后。 */
export function byUrgency(todayIso: string): (a: Todo, b: Todo) => number {
  const rank = (t: Todo) => (t.endDate ? (t.endDate < todayIso ? 0 : 1) : 2)
  return (a, b) => rank(a) - rank(b) || a.endDate.localeCompare(b.endDate)
}

/** 项目里最多 n 项未完成任务，按 byUrgency 排序。 */
export function upcomingTodos(p: Project, todayIso: string, n = 3): Todo[] {
  return p.todos
    .filter((x) => !x.done)
    .sort(byUrgency(todayIso))
    .slice(0, n)
}
