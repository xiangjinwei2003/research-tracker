import { useRef, useState, type DragEvent } from 'react'
import { useStore } from '@/data/store'
import { boardGroup, groupPatch, parseTodoDragPayload, type BoardGroup } from './taskBoard'
import { toast } from '@/shared/lib/toast'
import { groupMeta } from './boardMeta'

/**
 * 首页的拖动：任务拖到另一个分组，就改为该分组（某个优先级或待分配）；
 * 从项目列表拖来的任务改完后给出提示。放下时从 store 读当时的数据，不需要订阅。
 */
export function useBoardDrag() {
  const [overCol, setOverCol] = useState<BoardGroup | null>(null)
  const [draggingKey, setDraggingKey] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const dragRef = useRef<{ todoId: string; from: BoardGroup } | null>(null)
  const endDrag = () => {
    dragRef.current = null
    setDraggingKey(null)
    setOverCol(null)
    setDragActive(false)
  }
  const handleDrop = (group: BoardGroup, e: DragEvent<HTMLElement>) => {
    e.preventDefault()
    const own = dragRef.current
    endDrag()
    if (own) {
      if (own.from !== group) useStore.getState().updateTodo(own.todoId, groupPatch(group))
      return
    }
    const parsed = parseTodoDragPayload(
      e.dataTransfer.getData('application/x-rt-todo') || e.dataTransfer.getData('text/plain'),
    )
    if (!parsed) return
    const project = useStore
      .getState()
      .projects.find((p) => p.id === parsed.projectId && !p.archived)
    const todo = project?.todos.find((t) => t.id === parsed.todoId && !t.done)
    if (!project || !todo || boardGroup(todo) === group) return
    useStore.getState().updateTodo(todo.id, groupPatch(group))
    toast({ message: `已将「${todo.title || '未命名任务'}」设为${groupMeta(group).label}` })
  }
  return {
    overCol,
    setOverCol,
    draggingKey,
    setDraggingKey,
    dragActive,
    setDragActive,
    dragRef,
    endDrag,
    handleDrop,
  }
}
