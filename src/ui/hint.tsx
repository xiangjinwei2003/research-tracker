import { useEffect, useRef } from 'react'

const DELAY = 500
/** 提示刚消失的这段时间内移到另一个按钮，立即显示。 */
const WARM = 300
const GAP = 6
const EDGE = 8

/**
 * 悬停提示：全应用一个元素，按 `data-hint` 属性显示，按钮自己不挂任何监听。
 * 被截断的文字不需要写属性，悬停时显示全文。
 * 鼠标停留或键盘焦点进入时出现，按下、滚动、按键时消失；触屏不显示。
 */
export function HintHost() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => (ref.current ? startHints(ref.current) : undefined), [])
  return <div ref={ref} popover="manual" className="hint" aria-hidden />
}

function startHints(tip: HTMLElement): () => void {
  let anchor: HTMLElement | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let hiddenAt = 0

  const show = (el: HTMLElement, warm: boolean) => {
    // 停留期间按钮可能已被移除，或它的菜单已经打开。
    if (!el.isConnected || el.hasAttribute('data-open')) return
    const key = el.dataset.hintKey
    tip.textContent = el.dataset.hint ?? el.textContent
    if (key) {
      const kbd = document.createElement('kbd')
      kbd.textContent = key
      tip.append(kbd)
    }
    // 先收起再打开，保证排在已打开的对话框之上。
    if (tip.matches(':popover-open')) tip.hidePopover()
    tip.toggleAttribute('data-warm', warm)
    tip.showPopover()
    place(tip, el)
  }
  const hide = () => {
    clearTimeout(timer)
    anchor = null
    if (!tip.matches(':popover-open')) return
    tip.hidePopover()
    hiddenAt = performance.now()
  }
  const enter = (target: EventTarget | null, now: boolean) => {
    const el =
      target instanceof Element
        ? (target.closest<HTMLElement>('[data-hint]') ?? truncated(target))
        : null
    if (el === anchor) return
    hide()
    if (!el) return
    anchor = el
    const warm = performance.now() - hiddenAt < WARM
    timer = setTimeout(() => show(el, warm), now || warm ? 0 : DELAY)
  }

  const onOver = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !e.buttons) enter(e.target, false)
  }
  const onFocus = (e: FocusEvent) => {
    if (e.target instanceof Element && e.target.matches(':focus-visible')) enter(e.target, true)
  }
  const events: [string, EventListener][] = [
    ['pointerover', onOver as EventListener],
    ['focusin', onFocus as EventListener],
    ['focusout', hide],
    ['pointerdown', hide],
    ['keydown', hide],
    ['scroll', hide],
  ]
  for (const [type, fn] of events)
    document.addEventListener(type, fn, { capture: true, passive: true })
  document.documentElement.addEventListener('pointerleave', hide)
  return () => {
    hide()
    for (const [type, fn] of events) document.removeEventListener(type, fn, { capture: true })
    document.documentElement.removeEventListener('pointerleave', hide)
  }
}

/** 单行省略或多行省略、并且确实放不下的元素。 */
function truncated(target: Element): HTMLElement | null {
  if (!(target instanceof HTMLElement)) return null
  const { scrollWidth, clientWidth, scrollHeight, clientHeight } = target
  if (scrollWidth <= clientWidth && scrollHeight <= clientHeight) return null
  const { textOverflow, webkitLineClamp } = getComputedStyle(target)
  const clipped =
    (textOverflow === 'ellipsis' && scrollWidth > clientWidth) ||
    (webkitLineClamp !== 'none' && scrollHeight > clientHeight)
  return clipped ? target : null
}

function place(tip: HTMLElement, el: HTMLElement): void {
  const a = el.getBoundingClientRect()
  const { width, height } = tip.getBoundingClientRect()
  const clampX = (x: number) => Math.max(EDGE, Math.min(x, innerWidth - width - EDGE))
  let left = clampX(a.left + (a.width - width) / 2)
  let top = a.bottom + GAP
  if (el.dataset.hintSide === 'right') {
    left = a.right + GAP
    top = a.top + (a.height - height) / 2
  } else if (el.dataset.hintSide === 'top' || top + height > innerHeight - EDGE) {
    top = a.top - height - GAP
    if (top < EDGE) top = a.bottom + GAP
  }
  tip.style.left = `${Math.round(left)}px`
  tip.style.top = `${Math.round(top)}px`
}
