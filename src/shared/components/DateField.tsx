import { CalendarDays } from 'lucide-react'
import { fmtMD, parse } from '@/shared/lib/date'
import { cn } from '@/shared/lib/cn'
import { DatePopover, type OpenControl } from './DatePopover'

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
          'flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-md bg-secondary px-2.5 text-sm tabular-nums outline-none transition-[background-color,box-shadow] hover:bg-input focus-ring',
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
