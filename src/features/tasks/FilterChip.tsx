import { X } from 'lucide-react'
import { Hint } from '@/shared/components/Hint'

/** 已生效的筛选条件，点叉号移除。 */
export function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-6 max-w-[16rem] items-center gap-1 rounded-full bg-accent pl-2.5 pr-1 text-accent-foreground">
      <span className="truncate">{label}</span>
      <Hint label="移除筛选">
        <button
          type="button"
          onClick={onClear}
          aria-label={`移除筛选：${label}`}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full hover:bg-selected focus-ring"
        >
          <X size={11} strokeWidth={2.5} />
        </button>
      </Hint>
    </span>
  )
}
