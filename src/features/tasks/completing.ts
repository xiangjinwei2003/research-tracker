import { useSyncExternalStore } from 'react'
import { useStore } from '@/data/store'
import { findTodo } from '@/data/selectors'
import { completeTodo } from './todoActions'

/** 勾选后先显示完成状态，停留这么久再从列表移除。最后 160 毫秒淡出，见 tasks.css 的 task-leave。 */
const LINGER_MS = 600

/**
 * 正在停留的任务。放在模块里，行被卸载（切换分区、换筛选）也会按时完成；
 * 停留期间再点一次取消。
 */
const lingering = new Map<string, ReturnType<typeof setTimeout>>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

function finish(todoId: string): void {
  clearTimeout(lingering.get(todoId))
  lingering.delete(todoId)
  notify()
  completeTodo(todoId)
}

/** 切换完成状态：未完成的先停留再完成，已完成的直接改回未完成。 */
export function toggleTodo(todoId: string): void {
  const state = useStore.getState()
  if (findTodo(state, todoId)?.todo.done) {
    state.updateTodo(todoId, { done: false })
    return
  }
  const timer = lingering.get(todoId)
  if (timer !== undefined) {
    clearTimeout(timer)
    lingering.delete(todoId)
  } else {
    lingering.set(
      todoId,
      setTimeout(() => finish(todoId), LINGER_MS),
    )
  }
  notify()
}

if (typeof window !== 'undefined') {
  // 停留期间关闭页面时立即完成。
  window.addEventListener('pagehide', () => [...lingering.keys()].forEach(finish))
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useCompleting(todoId: string): boolean {
  return useSyncExternalStore(subscribe, () => lingering.has(todoId))
}
