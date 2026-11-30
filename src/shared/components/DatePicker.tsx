import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CalendarDays } from 'lucide-react'
import { Calendar } from '@/shared/ui/calendar'
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { Button } from '@/shared/ui/button'
import { dueLabel, fmtMD, parse, today } from '@/shared/lib/date'
import { cn } from '@/shared/lib/cn'

/** 由调用方控制开关时传入；不传时弹层自己管理，点击触发器打开。 */
interface OpenControl {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** 选完或按 Esc 关闭后焦点回到这里（默认回到触发器）；点了弹层外面时不移动焦点。 */
  returnFocus?: RefObject<HTMLElement | null>
}

/**
 * 日期弹层：触发器由调用方给出，弹出与日历页同一套月历。
 * 全应用的日期选择都走这里，不再使用浏览器原生日期框。
 * 打开时焦点落在已选日期（没有时为今天），方向键换日期，回车选定。
 */
function DatePopover({
  value,
  onChange,
  max,
  clearable,
  align = 'start',
  anchor = false,
  open: openProp,
  onOpenChange,
  returnFocus,
  onInteractOutside,
  children,
}: OpenControl & {
  value: string
  onChange: (iso: string) => void
  /** 可选的最晚日期（含），ISO YYYY-MM-DD。 */
  max?: string
  clearable: boolean
  align?: 'start' | 'end'
  /** children 只作定位，不作触发器：点击它不会打开弹层，开关全由 open 决定。 */
  anchor?: boolean
  onInteractOutside?: (event: Event) => void
  children: ReactNode
}) {
  const [innerOpen, setInnerOpen] = useState(false)
  const open = openProp ?? innerOpen
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setInnerOpen(next)
    onOpenChange?.(next)
  }
  // 这一次打开期间是否点过弹层外面：点过就让焦点留在用户点的地方。
  const outside = useRef(false)
  // 由选定或 Esc 发起的关闭：焦点同步移回 returnFocus，不等弹层卸载后的异步回调，
  // 紧接着按回车就落在输入框上。这次焦点移动不算用户点了外面。
  const closing = useRef(false)
  const focusBack = () => {
    closing.current = true
    returnFocus?.current?.focus()
  }
  const selected = parse(value) ?? undefined
  const maxDate = max ? (parse(max) ?? undefined) : undefined
  const pick = (iso: string) => {
    onChange(iso)
    setOpen(false)
    focusBack()
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {anchor ? (
        <PopoverAnchor asChild>{children}</PopoverAnchor>
      ) : (
        <PopoverTrigger asChild>{children}</PopoverTrigger>
      )}
      <PopoverContent
        align={align}
        className="w-auto p-0"
        // 关闭时不播放退出动画：选定后月历立刻消失，不留一段还能接收按键的淡出。
        style={open ? undefined : { animation: 'none' }}
        onClick={(e) => e.stopPropagation()}
        // 打开时焦点落在月历标出的那一天（已选日期，否则今天）。在模态对话框里，月历自己的聚焦
        // 会先被对话框的焦点限制拉回输入框，Radix 随后默认聚焦第一个按钮「上个月」，这里改为那一天。
        onOpenAutoFocus={(e) => {
          const day = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
            '[data-focused=true] button',
          )
          if (!day) return
          e.preventDefault()
          day.focus()
        }}
        onEscapeKeyDown={focusBack}
        onInteractOutside={(e) => {
          if (closing.current) {
            e.preventDefault()
            return
          }
          outside.current = true
          onInteractOutside?.(e)
        }}
        onCloseAutoFocus={(e) => {
          const wasOutside = outside.current
          outside.current = false
          closing.current = false
          if (!returnFocus) return
          e.preventDefault()
          if (!wasOutside) returnFocus.current?.focus()
        }}
      >
        <Calendar
          mode="single"
          autoFocus
          selected={selected}
          defaultMonth={selected ?? new Date()}
          onSelect={(d) => d && pick(format(d, 'yyyy-MM-dd'))}
          disabled={maxDate ? { after: maxDate } : undefined}
          weekStartsOn={0}
          locale={zhCN}
          className="[--cell-size:2.25rem]"
        />
        <div className="flex items-center justify-between gap-2 px-3 pb-3">
          <Button size="sm" variant="ghost" onClick={() => pick(today())}>
            今天
          </Button>
          {clearable && value ? (
            <Button size="sm" variant="ghost" onClick={() => pick('')}>
              清除
            </Button>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** 表单里的日期字段：与输入框、选择框同一外观。 */
export function DateField({
  id,
  value,
  onChange,
  max,
  clearable = true,
  placeholder = '未设置',
  className,
  ...control
}: OpenControl & {
  id?: string
  value: string
  onChange: (iso: string) => void
  max?: string
  clearable?: boolean
  placeholder?: string
  className?: string
}) {
  const d = parse(value)
  return (
    <DatePopover value={value} onChange={onChange} max={max} clearable={clearable} {...control}>
      <button
        id={id}
        type="button"
        className={cn(
          'flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-md bg-secondary px-2.5 text-sm tabular-nums outline-none transition-[background-color,box-shadow] hover:bg-input focus-visible:ring-2 focus-visible:ring-ring',
          !d && 'text-muted-foreground',
          className,
        )}
      >
        <span className="truncate">{d ? `${d.getFullYear()}年${fmtMD(value)}` : placeholder}</span>
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
    </DatePopover>
  )
}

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

/** 任务行上的截止日期按钮：显示相对日期文字，点击弹出月历，可清除。 */
export function DateButton({
  value,
  todayIso,
  onChange,
  className,
}: {
  value: string
  todayIso: string
  onChange: (date: string) => void
  className?: string
}) {
  const due = dueLabel(value, todayIso)
  return (
    <span className={cn('inline-flex shrink-0', className)}>
      <DatePopover value={value} onChange={onChange} clearable align="end">
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          aria-label={`修改截止日期，当前 ${fmtMD(value) || '未设置'}`}
          className={cn(
            'inline-flex h-7 items-center rounded-md px-1.5 text-sm tabular-nums transition-colors hover:bg-hover hover:text-foreground focus-ring',
            due?.tone === 'overdue'
              ? 'text-destructive'
              : due?.tone === 'today'
                ? 'text-today'
                : 'text-muted-foreground',
            // 没有日期时按 reveal 的规则出现（所在行带 reveal-scope），避免每行重复一个占位文字
            !due && 'reveal',
          )}
        >
          {due?.text ?? '设置日期'}
        </button>
      </DatePopover>
    </span>
  )
}
