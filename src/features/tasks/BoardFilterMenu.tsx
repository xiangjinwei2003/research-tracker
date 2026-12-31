import { Check, ListFilter } from 'lucide-react'
import { NO_PROJECT, type DueFilter } from './taskBoard'
import { cn } from '@/shared/lib/cn'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { DUE_OPTIONS } from './boardMeta'
import type { Project } from '@/data/types'

interface Props {
  due: DueFilter
  onDueChange: (due: DueFilter) => void
  /** 当前筛选的项目，'all' 为全部项目，NO_PROJECT 为未加入项目。 */
  projectId: string
  onProjectChange: (projectId: string) => void
  /** 可选的项目（未归档）。 */
  projects: Project[]
  /** 生效的筛选条件数，显示在按钮上。 */
  count: number
}

/** 首页的筛选菜单：按截止日期与项目筛选任务。 */
export function BoardFilterMenu({
  due,
  onDueChange,
  projectId,
  onProjectChange,
  projects,
  count,
}: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm transition-colors hover:bg-hover focus-ring data-[state=open]:bg-hover',
          count ? 'text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
        )}
        aria-label="筛选"
      >
        <ListFilter size={15} />
        <span className="max-sm:sr-only">筛选</span>
        {count ? <span className="tabular-nums">{count}</span> : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[70vh] w-60 overflow-y-auto">
        <DropdownMenuLabel>截止日期</DropdownMenuLabel>
        {DUE_OPTIONS.map((o) => (
          <DropdownMenuItem key={o.value} onSelect={() => onDueChange(o.value)}>
            <Check className={due === o.value ? '' : 'opacity-0'} />
            {o.label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>项目</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => onProjectChange('all')}>
          <Check className={projectId === 'all' ? '' : 'opacity-0'} />
          全部项目
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onProjectChange(NO_PROJECT)}>
          <Check className={projectId === NO_PROJECT ? '' : 'opacity-0'} />
          未加入项目
        </DropdownMenuItem>
        {projects.map((p) => (
          <DropdownMenuItem key={p.id} onSelect={() => onProjectChange(p.id)}>
            <Check className={projectId === p.id ? '' : 'opacity-0'} />
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ background: p.color }}
            />
            <span className="truncate">{p.title || '未命名项目'}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
