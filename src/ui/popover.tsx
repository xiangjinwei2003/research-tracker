import type { ReactElement, ReactNode } from 'react'
import { Popover as PopoverRoot, PopoverContent, PopoverTrigger } from '@ui-sdk/react/popover'
import { useState } from 'react'
import { cn } from '@/lib/cn'

interface PopoverProps {
  /** 打开弹层的按钮。 */
  trigger: ReactElement
  /** 读屏名称。 */
  label: string
  align?: 'start' | 'center' | 'end'
  side?: 'top' | 'bottom' | 'right'
  className?: string
  children: ReactNode | ((close: () => void) => ReactNode)
}

/** 挂在按钮上的弹层，触屏小屏变为底部面板。内容在打开时才渲染。 */
export function Popover({
  trigger,
  label,
  align = 'center',
  side = 'bottom',
  className,
  children,
}: PopoverProps) {
  const [open, setOpen] = useState(false)
  return (
    <PopoverRoot open={open} onOpenChange={setOpen} presentation="auto">
      <PopoverTrigger render={trigger} />
      <PopoverContent
        className={cn('popover', className)}
        aria-label={label}
        align={align}
        side={side}
        sideOffset={6}
      >
        {typeof children === 'function' ? children(() => setOpen(false)) : children}
      </PopoverContent>
    </PopoverRoot>
  )
}
