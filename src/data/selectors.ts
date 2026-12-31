import { today } from '@/shared/lib/date'
import type { AppState, Project, Todo } from './types'

/** 任务和它所在的项目，未加入项目的 project 为 null。 */
export interface PlacedTodo {
  project: Project | null
  todo: Todo
}

type TodoHome = Pick<AppState, 'projects' | 'inbox'>

/** 首页与日历显示的任务：未归档项目里的，加上未加入项目的。含已完成的。 */
export function visibleTodos({ projects, inbox }: TodoHome): PlacedTodo[] {
  return [
    ...projects
      .filter((p) => !p.archived)
      .flatMap((project) => project.todos.map((todo) => ({ project, todo }))),
    ...inbox.map((todo) => ({ project: null, todo })),
  ]
}

/** 按 id 找任务及其所在的项目，也找未加入项目的任务。任务 id 全局唯一，调用方不需要知道它属于哪个项目。 */
export function findTodo({ projects, inbox }: TodoHome, todoId: string): PlacedTodo | null {
  for (const project of projects) {
    const todo = project.todos.find((t) => t.id === todoId)
    if (todo) return { project, todo }
  }
  const loose = inbox.find((t) => t.id === todoId)
  return loose ? { project: null, todo: loose } : null
}

/** 项目里最多 n 项未完成任务：逾期的在前，其余按截止日期，没有日期的排最后。 */
export function upcomingTodos(p: Project, n = 3): Todo[] {
  const t = today()
  return p.todos
    .filter((x) => !x.done)
    .sort((a, b) => {
      const aOver = !!a.endDate && a.endDate < t
      const bOver = !!b.endDate && b.endDate < t
      if (aOver !== bOver) return aOver ? -1 : 1
      return (a.endDate || '9999-12-31').localeCompare(b.endDate || '9999-12-31')
    })
    .slice(0, n)
}
