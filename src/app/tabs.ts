import { Archive, CalendarDots, ChartBar, CheckCircle, GraduationCap, NotePencil } from '@/ui/icons'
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

export const TAB_ICON: Record<Tab, IconType> = {
  dashboard: CheckCircle,
  notes: NotePencil,
  timeline: CalendarDots,
  review: ChartBar,
  phd: GraduationCap,
  archived: Archive,
}
