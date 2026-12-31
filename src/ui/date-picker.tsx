import type { ComponentProps } from 'react'
import { cn } from '@/lib/cn'
import { t } from '@/i18n'
import { dayTitle } from '@/i18n/format'
import { overlays } from './overlays'

interface PickDateOptions {
  /** 弹层对齐的元素，关闭后焦点回到它或 returnFocus。 */
  anchor: HTMLElement
  value?: string
  /** 可选的最晚日期（含）。 */
  max?: string
  /** 显示「清除」，选中后返回空字符串。 */
  clearable?: boolean
  align?: 'start' | 'end'
  returnFocus?: HTMLElement | null
}

/**
 * 弹出月历选一个日期。返回 YYYY-MM-DD，选「清除」返回空字符串，没有选就关闭返回 null。
 * 全应用共用一个月历，任何按钮、菜单项、快捷键都可以调用。
 */
export async function pickDate({
  anchor,
  value = '',
  max,
  clearable = false,
  align = 'start',
  returnFocus = anchor,
}: PickDateOptions): Promise<string | null> {
  const { showDatePicker } = await overlays()
  anchor.setAttribute('data-open', '')
  const { picked, pressedOutside } = await showDatePicker(
    { value, max, clearable },
    { anchor, align, container: anchor.closest('.dialog') },
  )
  anchor.removeAttribute('data-open')
  // 点了弹层外面时，焦点留在用户点的地方。
  if (!pressedOutside) returnFocus?.focus()
  return picked
}

interface DateFieldProps extends Omit<ComponentProps<'button'>, 'value' | 'onChange' | 'title'> {
  value: string
  onChange: (iso: string) => void
  max?: string
  clearable?: boolean
}

/** 表单里的日期，外观与输入框一致。 */
export function DateField({
  value,
  onChange,
  max,
  clearable = true,
  className,
  ...props
}: DateFieldProps) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className={cn('field', !value && 'text-muted-foreground', className)}
      onClick={async (e) => {
        const picked = await pickDate({ anchor: e.currentTarget, value, max, clearable })
        if (picked !== null) onChange(picked)
      }}
      {...props}
    >
      {value ? dayTitle(value) : t('ui.none')}
    </button>
  )
}
