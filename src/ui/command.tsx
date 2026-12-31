import { useState, type ReactNode } from 'react'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@ui-sdk/react/command'
import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'

export interface SearchItem {
  value: string
  label: string
  mark?: ReactNode
  checked?: boolean
  /** 上级的名称。没有搜索时缩进在上级下面；搜索时上级可能不在列表里，写在右侧。输入上级的名称也能找到。 */
  parent?: string
}

interface SearchListProps {
  label: string
  empty: string
  groups: SearchItem[][]
  onSelect: (value: string) => void
}

/** 可搜索的列表：输入筛选，上下键移动，回车选中。放在对话框或弹层里用。 */
export function SearchList({ label, empty, groups, onSelect }: SearchListProps) {
  const [searching, setSearching] = useState(false)
  return (
    <Command
      filter="contains"
      onAction={onSelect}
      onQueryChange={(query) => setSearching(query.trim() !== '')}
    >
      <CommandInput data-autofocus className="field" aria-label={label} placeholder={label} />
      <CommandEmpty>
        <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>
      </CommandEmpty>
      <CommandList className="search-list">
        {groups.map((items) => (
          <CommandGroup key={items[0]?.value}>
            {items.map((item) => (
              <CommandItem
                key={item.value}
                value={item.value}
                label={item.label}
                keywords={item.parent ? [item.parent] : undefined}
                className={cn('menu-item', item.parent && !searching && 'pl-9')}
              >
                {item.mark}
                <span className="min-w-0 truncate">{item.label}</span>
                {searching && item.parent ? (
                  <span className="ml-auto max-w-1/2 shrink-0 truncate pl-4 text-sm text-muted-foreground">
                    {item.parent}
                  </span>
                ) : null}
                {item.checked ? <Check aria-hidden className="ml-auto" /> : null}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </Command>
  )
}
