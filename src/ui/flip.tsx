import { Component, createRef, type ComponentProps } from 'react'
import { fadeIn, halt, land, settle } from './motion'

interface FlipProps extends ComponentProps<'div'> {
  /** 这个值变化的那一次不播放，例如换了筛选条件或月份，内容已经不是同一批。 */
  still?: unknown
}

interface Spot {
  left: number
  top: number
  bottom: number
  /** 刚从指针上松开。 */
  dropped: boolean
}

type Spots = Map<string, Spot>

/**
 * 内容增删、换位后，带 `data-flip` 的元素从原来的位置滑到新位置，新出现的淡入。
 * 同一个 `data-flip` 在不同的父元素之间移动也接得上；元素可以嵌套，里层只补自己相对外层的位移。
 * 用类组件是因为只有 getSnapshotBeforeUpdate 能在 DOM 改变之前量到画面上的位置。
 */
export class Flip extends Component<FlipProps> {
  root = createRef<HTMLDivElement>()

  getSnapshotBeforeUpdate(previous: FlipProps): Spots | null {
    if (previous.still !== this.props.still || !this.root.current) return null
    const spots: Spots = new Map()
    for (const el of items(this.root.current)) {
      const at = spot(el)
      spots.set(el.dataset.flip!, at)
      if (at.dropped) spots.set(dropKey(el), at)
    }
    return spots
  }

  componentDidUpdate(_props: FlipProps, _state: unknown, before: Spots | null): void {
    if (before && this.root.current) play(this.root.current, before)
  }

  render() {
    const { still: _still, ...props } = this.props
    return <div {...props} ref={this.root} />
  }
}

const items = (root: HTMLElement): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>('[data-flip]'),
]

function spot(el: HTMLElement): Spot {
  const { left, top, bottom } = el.getBoundingClientRect()
  return { left, top, bottom, dropped: el.hasAttribute('data-dropped') }
}

/** 从别处（例如日历的「+n」弹层）拖来的一项，按 `data-id` 找到松手的位置。 */
const dropKey = (el: HTMLElement) => `drop ${el.dataset.id}`

const onScreen = ({ top, bottom }: Spot) => bottom > 0 && top < innerHeight

function play(root: HTMLElement, before: Spots): void {
  // 还在指针上的一项由拖动控制，它里面的内容跟着它走。
  const all = items(root).filter((el) => !el.closest('[data-dragging]'))
  for (const el of all) {
    halt(el)
    el.style.removeProperty('translate')
  }
  const after = all.map(spot)
  /** 每个元素实际播放的位移，新出现的记为 null。 */
  const played = new Map<Element, { x: number; y: number } | null>()
  all.forEach((el, i) => {
    const outer = played.get(el.parentElement?.closest('[data-flip]') ?? el)
    const from = before.get(el.dataset.flip!) ?? before.get(dropKey(el))
    if (!from) {
      played.set(el, null)
      // 外层已经在淡入时，里层跟着出现。
      if (outer !== null && onScreen(after[i])) fadeIn(el)
      return
    }
    const total = { x: from.left - after[i].left, y: from.top - after[i].top }
    const seen = onScreen(from) || onScreen(after[i])
    played.set(el, seen ? total : { x: 0, y: 0 })
    if (!seen) return
    const [x, y] = [total.x - (outer?.x ?? 0), total.y - (outer?.y ?? 0)]
    if (from.dropped) land(el, x, y)
    else settle(el, x, y)
  })
}
