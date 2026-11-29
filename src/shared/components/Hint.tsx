import { useRef, useState, type ReactElement } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip'

interface Props {
  /** 提示文字。 */
  label: string
  /** 跟在文字后面的快捷键，例如「N」「⌘↩」。 */
  shortcut?: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** 触发元素，必须能接收 ref 与事件（button 或把属性传给 button 的组件）。 */
  children: ReactElement
}

/**
 * 悬停提示，用 Radix Tooltip。只在悬停或键盘焦点时出现：
 * 菜单、对话框关闭后焦点被移回按钮时不出现，避免选完菜单项后按钮旁多出一条提示。
 */
export function Hint({ label, shortcut, side = 'bottom', children }: Props) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <Tooltip
      open={open}
      onOpenChange={(next) => {
        if (next && !trigger.current?.matches(':hover, :focus-visible')) return
        setOpen(next)
      }}
    >
      <TooltipTrigger asChild ref={trigger}>
        {children}
      </TooltipTrigger>
      <TooltipContent side={side} sideOffset={4}>
        {label}
        {shortcut ? (
          <span className="ml-2 tabular-nums text-muted-foreground">{shortcut}</span>
        ) : null}
      </TooltipContent>
    </Tooltip>
  )
}
