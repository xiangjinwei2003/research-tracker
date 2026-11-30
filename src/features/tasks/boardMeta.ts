import { fmtMD } from '@/shared/lib/date'
import type { BoardGroup, DueFilter } from './taskBoard'
import { PRIORITY_META } from '@/data/types'

/** 首页的分组与截止日期筛选：显示用的名称与颜色。 */
const PENDING_META = {
  label: '待分配',
  dot: 'bg-transparent ring-[1.5px] ring-inset ring-muted-foreground',
  text: 'text-foreground',
}

export function groupMeta(group: BoardGroup) {
  return group === 'pending' ? PENDING_META : PRIORITY_META[group]
}

export const DUE_OPTIONS: { value: DueFilter; label: string }[] = [
  { value: 'any', label: '不限' },
  { value: 'overdue', label: '逾期' },
  { value: 'undated', label: '无截止日期' },
]

export function dueLabelText(due: DueFilter): string {
  if (due === 'overdue') return '逾期'
  if (due === 'undated') return '无截止日期'
  return `${fmtMD(due)}到期`
}
