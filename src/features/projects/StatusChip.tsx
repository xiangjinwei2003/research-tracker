import type { ProjectStatus } from '@/data/types'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'

const TONE: Record<ProjectStatus, string> = {
  active: 'bg-green-3 text-green-11',
  waiting: 'bg-amber-3 text-amber-11',
  urgent: 'bg-red-3 text-red-11',
}

/** 项目的状态。 */
export function StatusChip({ status }: { status: ProjectStatus }) {
  return (
    <span className={cn('shrink-0 rounded-sm px-2 text-sm leading-6', TONE[status])}>
      {t(`project.statuses.${status}`)}
    </span>
  )
}
