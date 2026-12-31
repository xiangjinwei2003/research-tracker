import type { ReactNode } from 'react'
import {
  Select as SelectRoot,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Check, ChevronsUpDown } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface SelectOption<T extends string = string> {
  value: T
  label: string
  /** 名称前的标记，例如颜色圆点。 */
  mark?: ReactNode
}

export interface SelectProps<T extends string> {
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
