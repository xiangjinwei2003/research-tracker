import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control'
import {
  Select as SelectRoot,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Switch as SwitchRoot, SwitchThumb } from '@ui-sdk/react/switch'
import { Check, ChevronsUpDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export function Input({ bare, className, ...props }: ComponentProps<'input'> & { bare?: boolean }) {
  return (
    <input autoComplete="off" className={cn('field', bare && 'field-bare', className)} {...props} />
  )
}

/** 高度随内容变化由 CSS 的 field-sizing 完成，不支持的浏览器用脚本量高度。 */
const GROWS = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')

/** 高度随内容增长的多行输入，rows 是最少行数。 */
export function Textarea({
  bare,
  rows = 2,
  className,
  style,
  ref,
  ...props
}: ComponentProps<'textarea'> & { bare?: boolean }) {
  const own = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => own.current!)
  useLayoutEffect(() => {
    const el = own.current
    if (GROWS || !el) return
    el.style.height = '0px'
    el.style.height = `${el.scrollHeight}px`
  }, [props.value])
  return (
    <textarea
      ref={own}
      rows={rows}
      className={cn('field', bare && 'field-bare', className)}
      style={{ '--rows': rows, ...style } as CSSProperties}
      {...props}
    />
  )
}

/** 标签加控件。控件是按钮时用 as="div"，避免点标签触发按钮。 */
export function Field({
  label,
  as: Root = 'label',
  className,
  children,
}: {
  label: string
  as?: 'label' | 'div'
  className?: string
  children: ReactNode
}) {
  return (
    <Root className={cn('block min-w-0', className)}>
      <span className="label">{label}</span>
      {children}
    </Root>
  )
}

/** 一行设置：左侧名称，右侧控件。 */
export function SettingRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <span className="min-w-0">{label}</span>
      {children}
    </div>
  )
}

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  /** 名称前的标记，例如颜色圆点。 */
  mark?: ReactNode
}

interface SelectProps<T extends string> {
  label: string
  value: T
  options: SelectOption<T>[]
  onChange: (value: T) => void
  className?: string
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: SelectProps<T>) {
  const current = options.find((o) => o.value === value)
  return (
    <SelectRoot
      items={options}
      value={value}
      onValueChange={(next) => next !== null && onChange(next as T)}
      presentation="auto"
    >
      <SelectTrigger aria-label={label} className={cn('field select', className)}>
        <SelectValue>
          {current?.mark}
          <span className="truncate">{current?.label}</span>
        </SelectValue>
        <ChevronsUpDown aria-hidden />
      </SelectTrigger>
      <SelectContent className="menu" sideOffset={4}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="menu-item">
            {o.mark}
            <span className="min-w-0 truncate">{o.label}</span>
            <SelectItemIndicator className="ml-auto">
              <Check aria-hidden className="size-4 text-muted-foreground" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  )
}

export function Switch({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <SwitchRoot
      className="switch"
      aria-label={label}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
    >
      <SwitchThumb />
    </SwitchRoot>
  )
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: SelectProps<T>) {
  return (
    <SegmentedControl
      className={cn('segmented', className)}
      aria-label={label}
      value={value}
      onValueChange={(next) => next !== null && onChange(next as T)}
    >
      {options.map((o) => (
        <SegmentedControlItem key={o.value} value={o.value}>
          {o.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean
  onChange: () => void
  label: string
  className?: string
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={cn('checkbox', className)}
      onClick={(e) => {
        e.stopPropagation()
        onChange()
      }}
    >
      <Check strokeWidth={3.5} aria-hidden />
    </button>
  )
}
