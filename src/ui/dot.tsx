import { cn } from '@/lib/cn'

/** 颜色圆点。hollow 为空心，表示还没有归类。 */
export function Dot({
  color,
  hollow = false,
  className,
}: {
  /** CSS 颜色，不传时由 className 决定或显示为灰色。 */
  color?: string
  hollow?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn('dot', hollow && 'dot-hollow', className)}
      style={color ? { background: color } : undefined}
    />
  )
}
