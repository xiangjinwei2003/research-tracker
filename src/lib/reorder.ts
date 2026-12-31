import { useEffect, useRef, useState, type DragEvent } from 'react'

interface DragState {
  dragging: string | null
  over: string | null
}

const IDLE: DragState = { dragging: null, over: null }

/**
 * 列表拖动排序：松手时被拖的一项占据目标的位置。
 * 监听都挂在列表上，每一项只需要 `draggable` 和 `data-<name>-id`。嵌套的列表用不同的 name 区分。
 */
export function useReorder(name: string, ids: () => string[], onReorder: (ids: string[]) => void) {
  const [state, setState] = useState<DragState>(IDLE)
  const dragged = useRef<string | null>(null)
  const latest = useRef({ ids, onReorder })
  useEffect(() => {
    latest.current = { ids, onReorder }
  })

  const attr = `data-${name}-id`
  const idAt = (e: DragEvent) =>
    e.target instanceof Element ? (e.target.closest(`[${attr}]`)?.getAttribute(attr) ?? null) : null
  const end = () => {
    dragged.current = null
    setState(IDLE)
  }

  const list = {
    onDragStart: (e: DragEvent<HTMLElement>) => {
      const id = e.target instanceof Element ? e.target.getAttribute(attr) : null
      if (!id) return
      dragged.current = id
      e.dataTransfer.effectAllowed = 'move'
      // Firefox 要求写入数据才开始拖动。
      e.dataTransfer.setData('text/plain', id)
      // 拖动图像在这个事件之后才截取，等它完成再改样式。
      requestAnimationFrame(() => {
        if (dragged.current === id) setState({ dragging: id, over: null })
      })
    },
    onDragOver: (e: DragEvent<HTMLElement>) => {
      const from = dragged.current
      if (!from) return
      const id = idAt(e)
      if (!id) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      const over = id === from ? null : id
      setState((s) => (s.over === over ? s : { dragging: from, over }))
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      const from = dragged.current
      const to = idAt(e)
      if (!from) return
      e.preventDefault()
      end()
      const next = moved(latest.current.ids(), from, to)
      if (next) latest.current.onReorder(next)
    },
    onDragEnd: end,
  }
  return { ...state, list }
}

/** 把 `from` 移到 `to` 的位置。没有变化时返回 null。 */
export function moved(ids: string[], from: string, to: string | null): string[] | null {
  const a = ids.indexOf(from)
  const b = to === null ? -1 : ids.indexOf(to)
  if (a < 0 || b < 0 || a === b) return null
  const next = [...ids]
  next.splice(a, 1)
  next.splice(b, 0, from)
  return next
}
