import { useMemo, useState } from 'react'
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useToday } from '@/data/clock'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { openNewTask } from '@/features/tasks/boardFilter'
import { t } from '@/i18n'
import { monthTitle } from '@/i18n/format'
import { useSizeClass } from '@/lib/viewport'
import { Button, GlassButton, IconButton, Page, pickDate } from '@/ui'
import './calendar.css'
import { CompactMonth } from './CompactMonth'
import { MonthGrid } from './MonthGrid'
import { monthOf, overdue, shiftMonth, todosByDay } from './monthDays'

/** 截止日历：宽窗口是铺满页面的月视图，窄窗口是小月历加选中日的任务。 */
export default function Timeline() {
  const projects = useStore((s) => s.projects)
  const inbox = useStore((s) => s.inbox)
  const today = useToday()
  const compact = useSizeClass() === 'compact'
  const [month, setMonth] = useState(() => monthOf(today))
  const [selected, setSelected] = useState(today)
  const days = useMemo(() => todosByDay({ projects, inbox }), [projects, inbox])
  const late = useMemo(() => overdue(days, today), [days, today])

  const show = (iso: string) => {
    setMonth(monthOf(iso))
    setSelected(iso)
  }
  const turn = (by: number) => {
    const next = shiftMonth(month, by)
    setMonth(next)
    setSelected(next === monthOf(today) ? today : `${next}-01`)
  }

  return (
    <Page
      width={1440}
      className="flex flex-1 flex-col pt-2"
      title={
        <button
          type="button"
          className="touch-target flex items-center gap-1 rounded-sm"
          onClick={async (e) => {
            const picked = await pickDate({ anchor: e.currentTarget, value: selected })
            if (picked) show(picked)
          }}
        >
          {monthTitle(new Date(`${month}-01T00:00`))}
          <ChevronDown aria-hidden className="size-5 text-muted-foreground" />
        </button>
      }
      meta={
        late.first ? (
          <button
            type="button"
            className="touch-target rounded-xs text-destructive hover:underline"
            onClick={() => late.first && show(late.first)}
          >
            {t('task.overdue', { count: late.count })}
          </button>
        ) : null
      }
      actions={
        <>
          <IconButton label={t('ui.previousMonth')} onClick={() => turn(-1)}>
            <ChevronLeft aria-hidden />
          </IconButton>
          <Button variant="plain" onClick={() => show(today)}>
            {t('date.today')}
          </Button>
          <IconButton label={t('ui.nextMonth')} onClick={() => turn(1)}>
            <ChevronRight aria-hidden />
          </IconButton>
          <IconButton
            label={t('calendar.subscribe')}
            onClick={() => useUi.getState().open({ kind: 'subscribe' })}
          >
            <CalendarPlus aria-hidden />
          </IconButton>
        </>
      }
      dockCompact
      dock={
        <GlassButton label={t('task.new')} onClick={() => openNewTask({ date: selected })}>
          <Plus aria-hidden />
        </GlassButton>
      }
    >
      {compact ? (
        <CompactMonth
          month={month}
          days={days}
          today={today}
          selected={selected}
          onSelect={setSelected}
        />
      ) : (
        <MonthGrid month={month} days={days} today={today} />
      )}
    </Page>
  )
}
