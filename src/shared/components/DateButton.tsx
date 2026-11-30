import { dueLabel, fmtMD } from '@/shared/lib/date'
import { cn } from '@/shared/lib/cn'
import { DatePopover } from './DatePopover'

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
