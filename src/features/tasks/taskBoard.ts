import { byUrgency, visibleTodos, type PlacedTodo } from '@/data/selectors'
import { PRIORITY_ORDER, todoPriority, type AppState, type Priority, type Todo } from '@/data/types'

/** 项目筛选与项目选择里「未归类」的取值，其余取值为项目 id 或 'all'。 */
export const NO_PROJECT = 'none'

/** 截止日期筛选：不限、逾期、今天到期、没有日期。 */
export type DueFilter = 'any' | 'overdue' | 'today' | 'undated'

export interface BoardFilters {
  query: string
  /** 'all'、NO_PROJECT 或项目 id。 */
  projectId: string
  due: DueFilter
}

/** 首页的分组：先按优先级，待分配放在最后。 */
export type BoardGroup = 'pending' | Priority

export const BOARD_GROUPS: BoardGroup[] = [...PRIORITY_ORDER, 'pending']

export function boardGroup(todo: Todo): BoardGroup {
  return todo.pending ? 'pending' : todoPriority(todo)
}

/** 放进某组时写回任务的字段；指定优先级会在 store 里清掉待分配标记。 */
export function groupPatch(group: BoardGroup): Partial<Todo> {
  return group === 'pending' ? { pending: true } : { priority: group }
}

function matchesDue(todo: Todo, due: DueFilter, today: string): boolean {
  switch (due) {
    case 'any':
      return true
    case 'overdue':
      return !!todo.endDate && todo.endDate < today
    case 'today':
      return todo.endDate === today
    case 'undated':
      return !todo.endDate
  }
}

export interface Board {
  groups: Record<BoardGroup, PlacedTodo[]>
  /** 符合筛选的任务数。 */
  shown: number
  /** 逾期与今天到期的数量，按全部未完成任务统计，不受筛选影响。 */
  overdue: number
  dueToday: number
}

const collator = new Intl.Collator('zh-CN')

/** 首页的任务：未完成的，按筛选取出，分组后组内按日期、项目、标题排列。 */
export function buildBoard(
  state: Pick<AppState, 'projects' | 'inbox'>,
  { query, projectId, due }: BoardFilters,
  today: string,
): Board {
  const needle = query.trim().toLocaleLowerCase('zh-CN')
  const hit = (text = '') => text.toLocaleLowerCase('zh-CN').includes(needle)
  const board: Board = {
    groups: { high: [], normal: [], low: [], pending: [] },
    shown: 0,
    overdue: 0,
    dueToday: 0,
  }
  for (const item of visibleTodos(state)) {
    const { project, todo } = item
    if (todo.done) continue
    if (matchesDue(todo, 'overdue', today)) board.overdue++
    if (matchesDue(todo, 'today', today)) board.dueToday++
    if (projectId !== 'all' && (project?.id ?? NO_PROJECT) !== projectId) continue
    if (!matchesDue(todo, due, today)) continue
    if (needle && !hit(project?.title) && !hit(todo.title)) continue
    board.groups[boardGroup(todo)].push(item)
    board.shown++
  }
  const urgency = byUrgency(today)
  const order = (a: PlacedTodo, b: PlacedTodo) =>
    urgency(a.todo, b.todo) ||
    collator.compare(a.project?.title ?? '', b.project?.title ?? '') ||
    collator.compare(a.todo.title, b.todo.title)
  for (const group of BOARD_GROUPS) board.groups[group].sort(order)
  return board
}
