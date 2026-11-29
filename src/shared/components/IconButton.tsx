import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib/cn'
import { Hint } from './Hint'

interface Props extends Omit<ComponentProps<'button'>, 'title'> {
  /** 悬停提示的文字，也是默认的读屏名称。列表里需要带上对象名称时另传 aria-label。 */
  label: string
  /** 提示里跟在名称后面的快捷键。 */
  shortcut?: string
  /** 提示出现在按钮的哪一侧。 */
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** md 为 28px，sm 为 24px。 */
  size?: 'sm' | 'md'
}

/**
 * 只有图标的按钮。提示文字必填，悬停或键盘聚焦时显示。
 * 可以放进 DropdownMenuTrigger、PopoverTrigger 的 asChild 里，属性与 ref 会传到 button 上；
 * 这时 data-state 取菜单或弹层的状态，菜单打开时按钮保持按下的底色。
 */
export function IconButton({
  label,
  shortcut,
  side,
  size = 'md',
  className,
  type = 'button',
  'aria-label': ariaLabel,
  children,
  ...props
}: Props) {
  return (
    <Hint label={label} shortcut={shortcut} side={side}>
      <button
        type={type}
        aria-label={ariaLabel ?? label}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-ring disabled:pointer-events-none disabled:opacity-50 data-[state=open]:bg-hover data-[state=open]:text-foreground',
          size === 'md' ? 'size-7' : 'size-6',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    </Hint>
  )
}
