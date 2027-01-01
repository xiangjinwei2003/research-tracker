import { solveSpring } from '@ui-sdk/core/gesture'

/** 临界阻尼的弹簧：不回弹，0.36 秒左右到位。 */
const RESPONSE = 0.36
const FRAME_MS = 1000 / 60
const LONGEST_MS = 1000
/** 离终点不到这么多像素就算到位。 */
const REST = 0.3
const ID = 'settle'

const reduced = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * 让元素从偏移 (x, y) 处回到布局位置。列表让位、松手归位都用它，所以手感一致。
 * 只改 translate，由合成线程播放；减少动态效果时直接到位。
 * rest 是元素停下时仍保留的纵向偏移（排序时让出的位置）。
 */
export function settle(el: HTMLElement, x: number, y: number, rest = 0): Animation | null {
  if (reduced() || (Math.abs(x) < 0.5 && Math.abs(y) < 0.5)) return null
  const sx = solveSpring(RESPONSE, 1, x, 0)
  const sy = solveSpring(RESPONSE, 1, y, 0)
  const frames: Keyframe[] = []
  for (let t = 0; t < LONGEST_MS; t += FRAME_MS) {
    const [left, top] = [sx.position(t), sy.position(t)]
    if (Math.abs(left) < REST && Math.abs(top) < REST) break
    frames.push({ translate: `${left}px ${top + rest}px` })
  }
  frames.push({ translate: `0px ${rest}px` })
  return el.animate(frames, { id: ID, duration: (frames.length - 1) * FRAME_MS })
}

/** 停下没有播放完的归位。停之前量到的位置就是画面上的位置，可以从那里接着动。 */
export function halt(el: HTMLElement): void {
  for (const animation of el.getAnimations()) if (animation.id === ID) animation.cancel()
}

/** 新出现的一项：等其他项让出位置再淡入。 */
export function fadeIn(el: HTMLElement): void {
  el.animate(
    { opacity: [0, 1] },
    { delay: 80, duration: 200, easing: 'ease-out', fill: 'backwards' },
  )
}

/** 松手后的一项在归位途中排在其他内容之上。 */
export function land(el: HTMLElement, x: number, y: number): void {
  const animation = settle(el, x, y)
  el.toggleAttribute('data-dropped', animation !== null)
  if (!animation) return
  const done = () => {
    // 被打断后接着播放的，由新的一次来收尾。
    if (!el.getAnimations().some((a) => a.id === ID)) el.removeAttribute('data-dropped')
  }
  animation.onfinish = done
  animation.oncancel = done
}
