import { useStore } from '@/data/store'
import { CalendarDays } from 'lucide-react'
import { DeadlineCalendar } from './DeadlineCalendar'
import { PageHeader } from '@/shared/components/PageHeader'

/** 截止日历页：整屏月视图，任务按截止日期排在对应日期。 */
export function Timeline() {
  const projects = useStore((s) => s.projects)
  const inInbox = useStore((s) => s.inbox.length > 0)
  const hasActive = projects.some((p) => !p.archived)
  const hasArchived = projects.some((p) => p.archived)

  return (
    <main className="flex flex-1 flex-col px-4 pb-8 pt-2 sm:px-6 lg:pt-4">
      {hasActive || inInbox ? (
        <DeadlineCalendar />
      ) : (
        <PageHeader
          icon={CalendarDays}
          tint="text-purple-11"
          title="日历"
          subtitle={hasArchived ? '没有进行中的项目' : '还没有项目'}
        />
      )}
    </main>
  )
}
