import {
  Archive,
  CalendarDays,
  ChartColumn,
  CircleCheck,
  GraduationCap,
  NotebookPen,
} from 'lucide-react'
import type { Tab } from '@/data/ui'
import { IN_ARTIFACT } from '@/platform/runtime'
import type { IconType } from '@/ui'

/**
 * 分区的顺序：侧栏、底部导航与数字快捷键都按它排列。
 * 博士申请要调用 Claude，只在 Claude 的 Artifact 里出现。
 */
export const TAB_ORDER: readonly Tab[] = [
  'dashboard',
  'notes',
  'timeline',
  'review',
  ...(IN_ARTIFACT ? (['phd'] as const) : []),
  'archived',
]

/** 窄窗口的底部导航只放前四个，其余在「更多」里。 */
export const TABBAR_COUNT = 4

/** 导航图标各有固定颜色，用于区分分区；其余界面保持灰阶。 */
export const TAB_ICON: Record<Tab, { icon: IconType; tint: string }> = {
  dashboard: { icon: CircleCheck, tint: 'text-ring' },
  notes: { icon: NotebookPen, tint: 'text-cyan-11' },
  timeline: { icon: CalendarDays, tint: 'text-purple-11' },
  review: { icon: ChartColumn, tint: 'text-success' },
  phd: { icon: GraduationCap, tint: 'text-pink-11' },
  archived: { icon: Archive, tint: 'text-muted-foreground' },
}
