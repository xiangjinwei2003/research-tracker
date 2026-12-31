import { useStore } from '@/data/store'
import { findTodo } from '@/data/selectors'
import { toast } from '@/shared/lib/toast'
import { primeChime, reminderEnabled, requestNotifyPermission } from '@/platform/reminder'

/**
 * 完成或删除任务的统一入口：写入 store 并弹出带撤销的通知。
 * 首页任务行、项目列表、项目详情都走这里，行为一致。
 */
export function completeTodo(todoId: string) {
  const state = useStore.getState()
  const { updateTodo } = state
  const title = findTodo(state, todoId)?.todo.title
  updateTodo(todoId, { done: true })
  toast({
    message: `已完成「${title || '未命名任务'}」`,
    action: { label: '撤销', onClick: () => updateTodo(todoId, { done: false }) },
  })
}

export function deleteTodo(todoId: string) {
  const state = useStore.getState()
  const { removeTodo, undo } = state
  const title = findTodo(state, todoId)?.todo.title
  const token = removeTodo(todoId)
  if (!token) return
  toast({
    message: `已删除任务「${title || '未命名任务'}」`,
    action: { label: '撤销', onClick: () => undo(token) },
  })
}

/** 为某项任务开始一段专注。 */
export function startTodoFocus(todoId: string, plannedMin: number) {
  if (reminderEnabled()) {
    primeChime()
    void requestNotifyPermission()
  }
  const state = useStore.getState()
  state.startTimer({ plannedMin, projectId: findTodo(state, todoId)?.project?.id, todoId })
  toast({ message: `开始专注 ${plannedMin} 分钟` })
}
