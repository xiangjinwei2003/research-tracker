import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
} from 'react'
import { Plus } from 'lucide-react'
import { findTodo, type PlacedTodo } from '@/data/selectors'
import { useStore } from '@/data/store'
import { openTodo } from '@/data/ui'
import { openNewTask } from '@/features/tasks/boardFilter'
import { todoTitle } from '@/features/tasks/todoActions'
import { todoMenu } from '@/features/tasks/todoMenu'
import { t } from '@/i18n'
import { dayTitle, monthDay } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { Dot, IconButton, openContextMenu, Popover, toast } from '@/ui'
import { monthDays, monthOf } from './monthDays'
import { Weekdays } from './Weekdays'

/** 日期数字一行与每个任务一行的高度，与 calendar.css 一致。 */
const HEAD = 32
const CHIP = 24

interface Props {
  month: string
  days: Map<string, PlacedTodo[]>
  today: string
}

/** 铺满页面的月视图。每格放得下几个任务就显示几个，其余收进「+n」；任务可以拖到另一天改期。 */
export function MonthGrid({ month, days, today }: Props) {
  const dates = useMemo(() => monthDays(month), [month])
  const weeks = dates.length / 7
  const grid = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState(3)
  useLayoutEffect(() => {
    const el = grid.current
    if (!el) return
    const measure = () => setFits(Math.max(1, Math.floor((el.clientHeight / weeks - HEAD) / CHIP)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [weeks])
  const { over, handlers } = useReschedule()

  return (
    <div className="flex flex-1 flex-col">
      <Weekdays style="short" />
      <div
        ref={grid}
        className="cal-grid"
        style={{ '--weeks': weeks } as CSSProperties}
        {...handlers}
      >
        {dates.map((iso) => (
          <Day
            key={iso}
            iso={iso}
            items={days.get(iso)}
            today={today}
            outside={monthOf(iso) !== month}
            over={over === iso}
            fits={fits}
          />
        ))}
      </div>
    </div>
  )
}

interface DayProps {
  iso: string
  items?: PlacedTodo[]
  today: string
  outside: boolean
  over: boolean
  fits: number
}

function Day({ iso, items = [], today, outside, over, fits }: DayProps) {
  const day = Number(iso.slice(8))
  // 放不下时最后一行留给「+n」。
  const shown = items.length > fits ? items.slice(0, fits - 1) : items
  const rest = items.length - shown.length
  return (
    <div
      data-day={iso}
      className={cn('cal-day reveal-scope', outside && 'cal-outside', over && 'drop-target')}
    >
      <div className="cal-head">
        <IconButton
          label={t('task.new')}
          className="reveal mr-auto"
          onClick={() => openNewTask({ date: iso })}
        >
          <Plus aria-hidden />
        </IconButton>
        <span
          aria-label={dayTitle(iso)}
          aria-current={iso === today ? 'date' : undefined}
          className={cn('cal-date', (outside || iso < today) && 'text-muted-foreground')}
        >
          {day === 1 ? monthDay(iso) : day}
        </span>
      </div>
      {shown.map((item) => (
        <Chip key={item.todo.id} item={item} today={today} />
      ))}
      {rest ? (
        <Popover
          align="start"
          label={dayTitle(iso)}
          className="w-64 p-2"
          trigger={
            <button
              type="button"
              className="cal-chip text-muted-foreground"
              aria-label={t('calendar.more', { count: rest })}
            >
              +{rest}
            </button>
          }
        >
          {items.map((item) => (
            <Chip key={item.todo.id} item={item} today={today} />
          ))}
        </Popover>
      ) : null}
    </div>
  )
}

function Chip({ item: { project, todo }, today }: { item: PlacedTodo; today: string }) {
  return (
    <button
      type="button"
      draggable
      data-todo-id={todo.id}
      className="cal-chip"
      data-hint={[todoTitle(todo), project?.title].filter(Boolean).join('\n')}
      onClick={() => openTodo(todo.id)}
      onContextMenu={(e) => openContextMenu(e, todoMenu(todo.id, { anchor: e.currentTarget }))}
    >
      <Dot color={project?.color} className="size-1.5" />
      <span
        className={cn(
          'truncate',
          todo.done
            ? 'text-muted-foreground line-through'
            : todo.endDate < today && 'text-destructive',
        )}
      >
        {todoTitle(todo)}
      </span>
    </button>
  )
}

/** 把任务拖到另一天即改截止日期，通知里可以撤销。监听挂在整个月历上。 */
function useReschedule() {
  const dragged = useRef<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const dayAt = (e: DragEvent) =>
    e.target instanceof Element
      ? (e.target.closest<HTMLElement>('[data-day]')?.dataset.day ?? null)
      : null
  const end = () => {
    dragged.current = null
    setOver(null)
  }
  const handlers = {
    onDragStart: (e: DragEvent<HTMLElement>) => {
      const id = e.target instanceof HTMLElement ? e.target.dataset.todoId : undefined
      if (!id) return
      dragged.current = id
      e.dataTransfer.effectAllowed = 'move'
      // Safari 不带数据时不会开始拖动。
      e.dataTransfer.setData('text/plain', id)
    },
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!dragged.current) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setOver(dayAt(e))
    },
    onDragEnd: end,
    onDrop: (e: DragEvent<HTMLElement>) => {
      const id = dragged.current
      const day = dayAt(e)
      if (!id) return
      e.preventDefault()
      end()
      const { updateTodo } = useStore.getState()
      const from = findTodo(useStore.getState(), id)?.todo.endDate
      if (!day || from === undefined || from === day) return
      updateTodo(id, { endDate: day })
      toast(t('calendar.moved', { day: monthDay(day) }), {
        action: { label: t('ui.undo'), onSelect: () => updateTodo(id, { endDate: from }) },
      })
    },
  }
  return { over, handlers }
}
