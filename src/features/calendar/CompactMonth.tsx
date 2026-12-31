import type { PlacedTodo } from '@/data/selectors'
import { TaskList } from '@/features/tasks/TaskList'
import { t } from '@/i18n'
import { dayTitle } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { Dot, Empty, Section } from '@/ui'
import { monthDays, monthOf } from './monthDays'
import { Weekdays } from './Weekdays'

interface Props {
  month: string
  days: Map<string, PlacedTodo[]>
  today: string
  selected: string
  onSelect: (iso: string) => void
}

/** 小月历：有任务的日子带圆点（颜色为项目颜色，最多三个），下方是选中日的任务。 */
export function CompactMonth({ month, days, today, selected, onSelect }: Props) {
  const items = days.get(selected) ?? []
  return (
    <>
      <div>
        <Weekdays style="narrow" />
        <div className="cal-compact">
          {monthDays(month).map((iso) => {
            const open = days.get(iso)?.filter((x) => !x.todo.done) ?? []
            return (
              <button
                key={iso}
                type="button"
                aria-label={dayTitle(iso)}
                aria-pressed={iso === selected}
                aria-current={iso === today ? 'date' : undefined}
                className={cn(monthOf(iso) !== month && 'text-muted-foreground')}
                onClick={() => onSelect(iso)}
              >
                <span>{Number(iso.slice(8))}</span>
                <span className="flex h-1.5 gap-0.5">
                  {open.slice(0, 3).map(({ project, todo }) => (
                    <Dot key={todo.id} color={project?.color} className="size-1.5" />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
      </div>
      <Section
        title={dayTitle(selected)}
        count={items.length || null}
        className="flex flex-1 flex-col pt-4"
        contentClassName="flex flex-1 flex-col pt-1"
      >
        {items.length ? (
          <TaskList items={items} today={today} />
        ) : (
          <Empty title={t('calendar.empty')} />
        )}
      </Section>
    </>
  )
}
