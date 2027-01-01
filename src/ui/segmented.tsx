import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import { cn } from '@/lib/cn'
import type { SelectProps } from './select'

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
      <SegmentedControlIndicator />
      {options.map((o) => (
        <SegmentedControlItem key={o.value} value={o.value}>
          {o.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
