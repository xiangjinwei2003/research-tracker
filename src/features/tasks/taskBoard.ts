import { visibleTodos, type PlacedTodo } from '@/data/selectors'
import { PRIORITY_META, todoPriority, type AppState, type Priority, type Todo } from '@/data/types'

/** 项目筛选与项目选择里「未加入项目」的取值，其余取值为项目 id 或 'all'。 */
export const NO_PROJECT = 'none'

/**
 * 截止日期筛选。逾期、未排期、某一天到期三者互斥，所以是同一维度上的取值：
 * "any" 不筛选，"overdue" 逾期，"undated" 未排期，其余为 ISO 日期。
 */
export type DueFilter = 'any' | 'overdue' | 'undated' | (string & {})

export interface BoardFilters {
  today: string
  query: string
  /** 'all'、NO_PROJECT 或项目 id。 */
  projectId: string
  due: DueFilter
}

function matchesDue(todo: Todo, due: DueFilter, today: string): boolean {
  if (due === 'any') return true
  if (due === 'overdue') return !!todo.endDate && todo.endDate < today
  if (due === 'undated') return !todo.endDate
  return todo.endDate === due
}

export interface BoardResult {
  items: PlacedTodo[]
  stats: { total: number; overdue: number; dueToday: number }
}

/** 首页任务分组：先按优先级，待分配放在最后（紧挨项目列表）。 */
export type BoardGroup = 'pending' | Priority

export const BOARD_GROUPS: BoardGroup[] = ['high', 'normal', 'low', 'pending']

export function boardGroup(todo: Todo): BoardGroup {
  return todo.pending ? 'pending' : todoPriority(todo)
}

/** 放进某组时写回任务的字段；指定优先级会在 store 里清掉待分配标记。 */
export function groupPatch(group: BoardGroup): Partial<Todo> {
  return group === 'pending' ? { pending: true } : { priority: group }
}

function sortItems(a: PlacedTodo, b: PlacedTodo): number {
  const priority =
    PRIORITY_META[todoPriority(a.todo)].rank - PRIORITY_META[todoPriority(b.todo)].rank
  if (priority !== 0) return priority
  const byDate = (a.todo.endDate || '9999-12-31').localeCompare(b.todo.endDate || '9999-12-31')
  if (byDate !== 0) return byDate
  const byProject = (a.project?.title ?? '').localeCompare(b.project?.title ?? '', 'zh-CN')
  return byProject || a.todo.title.localeCompare(b.todo.title, 'zh-CN')
}

export function buildBoard(
  state: Pick<AppState, 'projects' | 'inbox'>,
  filters: BoardFilters,
): BoardResult {
  const query = filters.query.trim().toLocaleLowerCase('zh-CN')
  const items: PlacedTodo[] = []
  const hit = (text = '') => text.toLocaleLowerCase('zh-CN').includes(query)
  for (const item of visibleTodos(state)) {
    const { project, todo } = item
    if (todo.done) continue
    if (filters.projectId !== 'all' && (project?.id ?? NO_PROJECT) !== filters.projectId) continue
    if (!matchesDue(todo, filters.due, filters.today)) continue
    if (query && !hit(project?.title) && !hit(todo.title)) continue
    items.push(item)
  }
  items.sort(sortItems)
  return {
    items,
    stats: {
      total: items.length,
      overdue: items.filter(({ todo }) => !!todo.endDate && todo.endDate < filters.today).length,
      dueToday: items.filter(({ todo }) => todo.endDate === filters.today).length,
    },
  }
}

export function parseTodoDragPayload(raw: string): { projectId: string; todoId: string } | null {
  try {
    const value = JSON.parse(raw) as { projectId?: unknown; todoId?: unknown }
    if (typeof value.projectId !== 'string' || !value.projectId) return null
    if (typeof value.todoId !== 'string' || !value.todoId) return null
    return { projectId: value.projectId, todoId: value.todoId }
  } catch {
    return null
  }
}
