import { cn } from '@/lib/cn'
import { Dot } from '@/ui'
import type { BoardGroup } from './taskBoard'

const TONE: Record<BoardGroup, string> = {
  high: 'bg-priority-high',
  normal: 'bg-priority-normal',
  low: 'bg-priority-low',
  pending: '',
}

/** 优先级的圆点，待分配为空心。 */
export function GroupDot({ group, className }: { group: BoardGroup; className?: string }) {
  return <Dot hollow={group === 'pending'} className={cn(TONE[group], className)} />
}
