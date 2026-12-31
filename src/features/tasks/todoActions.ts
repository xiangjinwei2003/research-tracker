import { useStore } from '@/data/store'
import { findTodo } from '@/data/selectors'
import { toastUndo } from '@/features/undo/undo'
import { t } from '@/i18n'
import { toast } from '@/ui'

/** 任务的名称，没有填时为「未命名」。 */
export const todoTitle = (todo: { title: string }): string => todo.title || t('ui.untitled')

/** 完成任务，通知里可以撤销。首页、项目、日历都走这里。 */
export function completeTodo(todoId: string): void {
  const state = useStore.getState()
  const todo = findTodo(state, todoId)?.todo
  if (!todo) return
  state.updateTodo(todoId, { done: true })
  toast(t('task.completed', { title: todoTitle(todo) }), {
    action: {
      label: t('ui.undo'),
      onSelect: () => useStore.getState().updateTodo(todoId, { done: false }),
    },
  })
}

export function deleteTodo(todoId: string): void {
  const state = useStore.getState()
  const todo = findTodo(state, todoId)?.todo
  if (!todo) return
  toastUndo(t('task.deleted', { title: todoTitle(todo) }), state.removeTodo(todoId))
}
