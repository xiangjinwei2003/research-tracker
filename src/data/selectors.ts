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
