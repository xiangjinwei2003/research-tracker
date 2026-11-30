import { useRef, type ReactNode, type RefObject } from 'react'
import { DatePopover } from './DatePopover'

/**
 * 由调用方打开、挂在 children 上的月历：快速添加之后给刚建好的任务选截止日期，
 * 或从任务菜单里修改截止日期。选完或按 Esc 后焦点回到 input。
 * onClose 的 left 为 true 表示用户点了弹层和 input 以外的地方，调用方可以收起快速添加。
 */
export function DatePrompt({
  open,
  onPick,
  onClose,
  input,
  value = '',
  clearable = false,
  align,
  children,
}: {
  open: boolean
  /** 选定的日期；可清除时选「清除」传入 ''。 */
  onPick: (iso: string) => void
  onClose: (left: boolean) => void
  /** 关闭后焦点回到这里（快速添加的输入框、任务行的标题按钮）。 */
  input: RefObject<HTMLElement | null>
  /** 当前日期，月历打开时选中它。 */
  value?: string
  clearable?: boolean
  align?: 'start' | 'end'
  children: ReactNode
}) {
  const left = useRef(false)
  return (
    <DatePopover
      anchor
      open={open}
      onOpenChange={(next) => {
        if (next) return
        const wasLeft = left.current
        left.current = false
        onClose(wasLeft)
      }}
      onInteractOutside={(e) => {
        left.current = !input.current?.contains(e.target as Node)
      }}
      returnFocus={input}
      value={value}
      onChange={onPick}
      clearable={clearable}
      align={align}
    >
      {children}
    </DatePopover>
  )
}
