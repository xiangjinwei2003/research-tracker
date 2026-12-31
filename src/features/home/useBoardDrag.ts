import { useRef, useState, type DragEvent } from 'react'
import { findTodo } from '@/data/selectors'
import { useStore } from '@/data/store'
import { boardGroup, groupPatch, type BoardGroup } from '@/features/tasks/taskBoard'

interface DragState {
  dragging: string | null
  over: BoardGroup | null
}

const IDLE: DragState = { dragging: null, over: null }

function groupAt(e: DragEvent): BoardGroup | null {
  const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-group]') : null
  return (el?.dataset.group as BoardGroup | undefined) ?? null
}

/**
 * 把任务拖到另一个分组，改为该分组的优先级。分组里的任务与项目列表展开后的任务都可以拖，
 * 监听挂在整个首页上，任务行只需要 `draggable` 与 `data-todo-id`。
 */
export function useBoardDrag() {
  const [state, setState] = useState<DragState>(IDLE)
  const dragged = useRef<string | null>(null)
  const end = () => {
    dragged.current = null
    setState(IDLE)
  }

  const handlers = {
    onDragStart: (e: DragEvent<HTMLElement>) => {
      const id = e.target instanceof HTMLElement ? e.target.dataset.todoId : undefined
      if (!id) return
      dragged.current = id
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
      // 空的分组这时才显示。在事件里直接改布局，浏览器会取消拖动。
      requestAnimationFrame(() => {
        if (dragged.current === id) setState({ dragging: id, over: null })
      })
    },
    onDragOver: (e: DragEvent<HTMLElement>) => {
      const dragging = dragged.current
      if (!dragging) return
      const over = groupAt(e)
      if (over) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
      }
      setState((s) => (s.over === over ? s : { dragging, over }))
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      const id = dragged.current
      const group = groupAt(e)
      if (!id || !group) return
      e.preventDefault()
      end()
      const todo = findTodo(useStore.getState(), id)?.todo
      if (todo && boardGroup(todo) !== group) useStore.getState().updateTodo(id, groupPatch(group))
    },
    onDragEnd: end,
  }
  return { ...state, active: state.dragging !== null, handlers }
}
