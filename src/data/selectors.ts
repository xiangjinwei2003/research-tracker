import { today } from '@/shared/lib/date'
import type { Project, Todo } from './types'

/** 按 id 找任务及其所在的项目。任务 id 全局唯一，调用方不需要知道它属于哪个项目。 */
export function findTodo(
  projects: readonly Project[],
  todoId: string,
): { project: Project; todo: Todo } | null {
  for (const project of projects) {
    const todo = project.todos.find((t) => t.id === todoId)
    if (todo) return { project, todo }
  }
  return null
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
