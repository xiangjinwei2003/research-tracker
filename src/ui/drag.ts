import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { rubberBand } from '@ui-sdk/core/gesture'
import { halt, land, settle } from './motion'

/** 按下后移动这么远才算拖动，之前松手是点按。 */
const THRESHOLD = 5
/** 指针离滚动区域边缘这么近时自动滚动，越近越快。 */
const SCROLL_EDGE = 56
const SCROLL_STEP = 14
/** 指针离区域不到这么远就算在区域里。 */
const ZONE_GAP = 24

interface DragOptions {
  /** 只能上下移动。 */
  vertical?: boolean
  /** 上下移动的范围，超出后有阻尼。 */
  within?: HTMLElement
  onStart?: () => void
  /** 每帧一次，元素已经跟到指针处。offset 是它离开布局位置的纵向距离。 */
  onMove: (x: number, y: number, offset: number) => void
  /** 松手。在这里改数据；没有改动时元素自己回到原位。 */
  onDrop: () => void
  onCancel: () => void
}

/**
 * 让元素跟着鼠标或触控笔移动。列表变化、页面滚动时仍然贴着指针，按 Esc 取消。
 * 被拖的元素带 `data-dragging`，松手后归位途中带 `data-dropped`。触屏不拖动，操作在详情里。
 */
function startDrag(event: ReactPointerEvent, el: HTMLElement, options: DragOptions): void {
  if (event.button !== 0 || event.pointerType === 'touch') return
  const from = { x: event.clientX, y: event.clientY }
  const point = { ...from }
  const box = el.getBoundingClientRect()
  const grab = { x: from.x - box.left, y: from.y - box.top }
  const offset = { x: 0, y: 0 }
  const scroller = scrollParent(el)
  let frame = 0

  const follow = () => {
    if (!el.isConnected) return finish(false)
    autoScroll(scroller, point.y)
    const now = el.getBoundingClientRect()
    let top = point.y - grab.y
    if (options.within) {
      const limit = options.within.getBoundingClientRect()
      const [over, under] = [limit.top - top, top + now.height - limit.bottom]
      if (over > 0) top = limit.top - rubberBand(over, limit.height)
      else if (under > 0) top = limit.bottom - now.height + rubberBand(under, limit.height)
    }
    offset.y += top - now.top
    if (!options.vertical) {
      const left = Math.max(0, Math.min(point.x - grab.x, innerWidth - now.width))
      offset.x += left - now.left
    }
    el.style.translate = `${offset.x}px ${offset.y}px`
    options.onMove(point.x, point.y, offset.y)
    frame = requestAnimationFrame(follow)
  }

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== event.pointerId) return
    // 松手没有送达（例如按住 Ctrl 点按弹出了菜单），这时按键已经抬起。
    if (!(e.buttons & 1)) return finish(false)
    point.x = e.clientX
    point.y = e.clientY
    if (frame || Math.hypot(point.x - from.x, point.y - from.y) < THRESHOLD) return
    halt(el)
    getSelection()?.removeAllRanges()
    el.setAttribute('data-dragging', '')
    document.documentElement.setAttribute('data-dragging-any', '')
    options.onStart?.()
    follow()
  }

  const finish = (drop: boolean) => {
    for (const [type, fn] of events) window.removeEventListener(type, fn, true)
    if (!frame) return
    cancelAnimationFrame(frame)
    frame = 0
    window.addEventListener('click', swallow, true)
    setTimeout(() => window.removeEventListener('click', swallow, true))
    document.documentElement.removeAttribute('data-dragging-any')
    el.removeAttribute('data-dragging')
    el.setAttribute('data-dropped', '')
    flushSync(drop ? options.onDrop : options.onCancel)
    // 列表有变化时 Flip 已经接手并清掉了偏移。
    if (el.style.translate) {
      el.style.removeProperty('translate')
      land(el, offset.x, offset.y)
    }
  }

  const events: [string, EventListener][] = [
    ['pointermove', onMove as EventListener],
    ['pointerup', () => finish(true)],
    ['pointercancel', () => finish(false)],
    [
      'keydown',
      ((e: KeyboardEvent) => {
        if (!frame || e.key !== 'Escape') return
        // 只取消拖动，不关闭所在的对话框。
        e.preventDefault()
        e.stopPropagation()
        finish(false)
      }) as EventListener,
    ],
  ]
  for (const [type, fn] of events) window.addEventListener(type, fn, true)
}

/** 松手时浏览器还会发出一次点击，不让它打开详情。 */
function swallow(e: Event): void {
  e.preventDefault()
  e.stopPropagation()
}

function scrollParent(el: HTMLElement): HTMLElement {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (node.scrollHeight <= node.clientHeight) continue
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node
  }
  return document.documentElement
}

function autoScroll(scroller: HTMLElement, y: number): void {
  const page = scroller === document.documentElement
  const { top, bottom } = page ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect()
  const near = Math.max(0, SCROLL_EDGE - (y - top)) - Math.max(0, SCROLL_EDGE - (bottom - y))
  if (near) scroller.scrollTop -= Math.max(-1, Math.min(1, near / SCROLL_EDGE)) * SCROLL_STEP
}

/** 按下处所属的可拖动元素。标记写成 `data-drag="种类"` 与 `data-id`，嵌套时取最里面的一个。 */
function draggableAt(e: ReactPointerEvent, kind: string): HTMLElement | null {
  if (!(e.target instanceof Element) || e.target.closest('input, textarea')) return null
  const el = e.target.closest<HTMLElement>('[data-drag]')
  return el?.dataset.drag === kind ? el : null
}

/**
 * 列表拖动排序：被拖的一项跟着指针，其他项让出位置，松手落进空位。
 * 监听挂在列表上，每一项是列表的直接子元素，带 `data-drag` 与 `data-id`。列表要放在 Flip 里。
 */
export function useReorder(kind: string, onReorder: (ids: string[]) => void) {
  const latest = useRef(onReorder)
  useEffect(() => {
    latest.current = onReorder
  })

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const el = draggableAt(e, kind)
    const list = e.currentTarget
    if (!el || el.parentElement !== list) return
    const items = [...list.children] as HTMLElement[]
    const from = items.indexOf(el)
    let boxes: Box[] = []
    let to = from
    const gap = (index: number) => {
      if (index > from && index <= to) return -boxes[from].height
      return index < from && index >= to ? boxes[from].height : 0
    }
    const makeRoom = () =>
      items.forEach((item, i) => {
        if (item !== el) shift(item, gap(i))
      })
    startDrag(e, el, {
      vertical: true,
      within: list,
      onStart: () => {
        boxes = items.map((item) => ({ top: item.offsetTop, height: item.offsetHeight }))
      },
      onMove: (_x, _y, offset) => {
        const next = slotAt(boxes, from, boxes[from].top + offset)
        if (next === to) return
        to = next
        makeRoom()
      },
      onDrop: () => {
        if (to !== from)
          latest.current(
            moved(
              items.map((item) => item.dataset.id!),
              from,
              to,
            ),
          )
      },
      onCancel: () => {
        to = from
        makeRoom()
      },
    })
  }
  return { onPointerDown }
}

interface Box {
  top: number
  height: number
}

/** 让出 y 像素的位置，从画面上现在的位置滑过去。 */
function shift(el: HTMLElement, y: number): void {
  const value = y ? `0px ${y}px` : ''
  if (el.style.translate === value) return
  const before = el.getBoundingClientRect().top
  halt(el)
  el.style.translate = value
  settle(el, 0, before - el.getBoundingClientRect().top, y)
}

/** 被拖的一项顶边在 `top` 时应当占据第几个位置：越过相邻一项的中线就换位。 */
export function slotAt(boxes: Box[], from: number, top: number): number {
  const bottom = top + boxes[from].height
  const middle = ({ top, height }: Box) => top + height / 2
  let to = from
  while (to + 1 < boxes.length && bottom > middle(boxes[to + 1])) to++
  while (to > 0 && to <= from && top < middle(boxes[to - 1])) to--
  return to
}

/** 把第 `from` 项移到第 `to` 个位置。 */
export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

interface ZoneState {
  /** 正在拖动的一项的 id。 */
  dragging: string | null
  /** 指针所在的区域，松手后会放进去。 */
  over: string | null
}

const IDLE: ZoneState = { dragging: null, over: null }

/**
 * 把一项拖到另一个区域。监听挂在包含全部区域的元素上，区域带 `data-zone`，
 * 可拖动的元素带 `data-drag` 与 `data-id`。
 */
export function useDropZones(
  kind: string,
  onDrop: (id: string, zone: string) => void,
  { vertical = false }: { vertical?: boolean } = {},
) {
  const [state, setState] = useState<ZoneState>(IDLE)
  const latest = useRef(onDrop)
  useEffect(() => {
    latest.current = onDrop
  })

  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    const el = draggableAt(e, kind)
    const id = el?.dataset.id
    if (!el || !id) return
    const root = e.currentTarget
    let over: string | null = null
    startDrag(e, el, {
      vertical,
      onStart: () => setState({ dragging: id, over: null }),
      onMove: (x, y) => {
        const next = zoneAt(root, vertical ? null : x, y)
        if (next === over) return
        over = next
        setState({ dragging: id, over })
      },
      onDrop: () => {
        setState(IDLE)
        if (over !== null) latest.current(id, over)
      },
      onCancel: () => setState(IDLE),
    })
  }
  return { ...state, onPointerDown }
}

/** 离指针最近的区域，落在区域之间的空隙里也算。x 为 null 时只看纵向。 */
function zoneAt(root: HTMLElement, x: number | null, y: number): string | null {
  let nearest: string | null = null
  let least = ZONE_GAP
  for (const zone of root.querySelectorAll<HTMLElement>('[data-zone]')) {
    const box = zone.getBoundingClientRect()
    const dx = x === null ? 0 : Math.max(box.left - x, x - box.right, 0)
    const distance = Math.max(box.top - y, y - box.bottom, 0) + dx
    if (distance >= least) continue
    least = distance
    nearest = zone.dataset.zone!
  }
  return nearest
}
