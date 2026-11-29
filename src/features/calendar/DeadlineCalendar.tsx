import { useMemo, useRef, useState, type ComponentProps } from 'react'
import {
  addDays,
  addMonths,
  differenceInCalendarWeeks,
  endOfMonth,
  format,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CalendarDays, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useStore } from '@/data/store'
import { useActiveProjects } from '@/data/useActiveProjects'
import { useUi } from '@/data/ui'
import { toast } from '@/shared/lib/toast'
import { fmtMD, parse, today } from '@/shared/lib/date'
import type { Project } from '@/data/types'
import { Calendar, CalendarDayButton } from '@/shared/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'
import { PageHeader } from '@/shared/components/PageHeader'
import { Button } from '@/shared/ui/button'
import { cn } from '@/shared/lib/cn'
import { CalendarSubscribeDialog } from './CalendarSubscribeDialog'

/** 美式排法：周日是一周的第一列（与 Apple Calendar 默认一致）。 */
const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'] as const

/** 以周日为起点的一周，仅用于本日历视图；回顾页的周统计仍按周一起算。 */
const weekStartSun = (d: Date) => startOfWeek(d, { weekStartsOn: 0 })

type EventItem = { project: Project; todoId: string; title: string; done: boolean }

/** 拖动中的状态：包含放下时写回新日期所需的信息。 */
type DragPayload = { projectId: string; todoId: string; title: string; fromKey: string }

/** 仿 苹果日历的月视图，铺满视口：一行星期标题，下面是均分到底部的周行。每个日期格列出当天到期的内容（任务，圆点颜色为项目颜色）。过去的日期变暗，今天的数字显示实心圆。月份标签打开 react-day-picker 弹层，可跳转到任意月份。 */
export function DeadlineCalendar() {
  const projects = useActiveProjects()
  const updateTodo = useStore((s) => s.updateTodo)
  const [anchor, setAnchor] = useState<Date>(() => new Date())
  const [pickerOpen, setPickerOpen] = useState(false)
  const [subscribeOpen, setSubscribeOpen] = useState(false)
  const openTodo = useUi((s) => s.openTodo)
  const todayIso = today()

  // 拖动改期：正在拖动的卡片，以及当前悬停的日期格。
  const dragRef = useRef<DragPayload | null>(null)
  const [dragOverKey, setDragOverKey] = useState<string | null>(null)

  const handleDrop = (key: string) => {
    const d = dragRef.current
    dragRef.current = null
    setDragOverKey(null)
    if (!d || d.fromKey === key) return
    updateTodo(d.todoId, { endDate: key })
    toast({ message: `已将「${d.title || '未命名任务'}」改到 ${fmtMD(key)}` })
  }

  const byDay = useMemo(() => {
    const map = new Map<string, EventItem[]>()
    const push = (iso: string, e: EventItem) => {
      const d = parse(iso)
      if (!d) return
      const key = format(d, 'yyyy-MM-dd')
      const arr = map.get(key)
      if (arr) arr.push(e)
      else map.set(key, [e])
    }
    for (const p of projects) {
      for (const t of p.todos) {
        push(t.endDate, {
          project: p,
          todoId: t.id,
          title: t.title || '未命名任务',
          done: t.done,
        })
      }
    }
    return map
  }, [projects])

  // 在跳转用的迷你日历中带标记圆点的日期。
  const todoDates = useMemo(() => {
    const dates: Date[] = []
    for (const key of byDay.keys()) {
      const d = parse(key)
      if (d) dates.push(d)
    }
    return dates
  }, [byDay])

  // 月份网格：覆盖所选月份的整周（以周日为起点）。
  const monthStart = startOfMonth(anchor)
  const gridStart = weekStartSun(monthStart)
  const weekCount =
    differenceInCalendarWeeks(weekStartSun(endOfMonth(anchor)), gridStart, { weekStartsOn: 0 }) + 1
  // 依赖时间戳而不是 Date 对象：`weekStartSun` 每次渲染都返回新实例，
  // 以对象引用作依赖会使网格每次都重建。
  const gridStartMs = gridStart.getTime()
  const days = useMemo(
    () => Array.from({ length: weekCount * 7 }, (_, i) => addDays(gridStartMs, i)),
    [gridStartMs, weekCount],
  )

  // 标题行显示的本月合计。
  const todoCount = useMemo(() => {
    let n = 0
    for (const d of days) {
      if (!isSameMonth(d, anchor)) continue
      for (const e of byDay.get(format(d, 'yyyy-MM-dd')) ?? []) if (!e.done) n += 1
    }
    return n
  }, [days, anchor, byDay])

  // 未完成且已过截止日的任务，按日期升序；首页的逾期数与此一致。
  const overdueKeys = useMemo(() => {
    const keys: string[] = []
    for (const [key, evs] of byDay) {
      if (key >= todayIso) continue
      for (const e of evs) if (!e.done) keys.push(key)
    }
    return keys.sort()
  }, [byDay, todayIso])

  const isCurMonth = isSameMonth(anchor, new Date())
  const subtitle = (
    <>
      <span>{todoCount === 0 ? '本月没有到期的任务' : `本月 ${todoCount} 项到期`}</span>
      {overdueKeys.length ? (
        <button
          type="button"
          onClick={() => setAnchor(parse(overdueKeys[0]) ?? new Date())}
          className="rounded-sm text-destructive hover:underline focus-ring"
        >
          {overdueKeys.length} 项逾期
        </button>
      ) : null}
    </>
  )

  return (
    <section aria-label="截止月历" className="flex min-w-0 flex-1 flex-col">
      <CalendarSubscribeDialog open={subscribeOpen} onOpenChange={setSubscribeOpen} />
      <div className="mb-5">
        <PageHeader
          icon={CalendarDays}
          tint="text-purple-11"
          title="日历"
          subtitle={subtitle}
          actions={
            <>
              <Button
                variant="ghost"
                size="sm"
                className="mr-2"
                onClick={() => setSubscribeOpen(true)}
              >
                <CalendarPlus />
                订阅到苹果日历
              </Button>

              <button
                type="button"
                onClick={() => setAnchor((a) => addMonths(a, -1))}
                aria-label="上个月"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-ring"
              >
                <ChevronLeft size={16} />
              </button>

              <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1 rounded-md px-3 text-base font-semibold tabular-nums text-foreground transition-colors hover:bg-hover focus-ring"
                  >
                    {format(anchor, 'yyyy年M月')}
                    <ChevronDown size={14} className="text-muted-foreground" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-auto p-0">
                  <Calendar
                    mode="single"
                    selected={anchor}
                    onSelect={(d) => {
                      if (d) {
                        setAnchor(d)
                        setPickerOpen(false)
                      }
                    }}
                    defaultMonth={anchor}
                    weekStartsOn={0}
                    locale={zhCN}
                    modifiers={{ hasTodo: todoDates }}
                    components={{ DayButton: DayWithDot }}
                    className="[--cell-size:2.25rem]"
                  />
                </PopoverContent>
              </Popover>

              <button
                type="button"
                onClick={() => setAnchor((a) => addMonths(a, 1))}
                aria-label="下个月"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-hover hover:text-foreground focus-ring"
              >
                <ChevronRight size={16} />
              </button>

              {!isCurMonth ? (
                <Button variant="ghost" size="sm" onClick={() => setAnchor(new Date())}>
                  今天
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      <div className="flex flex-1 flex-col">
        {/* 星期标题，右对齐于日期数字上方，与 苹果日历一致。 */}
        <div className="cal-grid shrink-0">
          {WEEKDAY_CN.map((w) => (
            <div key={w} className="px-2 pb-2 text-right text-xs text-muted-foreground">
              周{w}
            </div>
          ))}
        </div>

        {/* 周行均分，填满剩余高度。 */}
        <div
          className="cal-grid flex-1"
          style={{ gridTemplateRows: `repeat(${weekCount}, minmax(4.5rem, 1fr))` }}
        >
          {days.map((d, i) => {
            const key = format(d, 'yyyy-MM-dd')
            const inMonth = isSameMonth(d, anchor)
            const isToday = key === todayIso
            const isPast = key < todayIso
            const evs = byDay.get(key) ?? []
            const lastRow = i >= (weekCount - 1) * 7
            const lastCol = i % 7 === 6
            return (
              <div
                key={key}
                onDragOver={(e) => {
                  e.preventDefault()
                  e.dataTransfer.dropEffect = 'move'
                  if (dragOverKey !== key) setDragOverKey(key)
                }}
                onDragLeave={(e) => {
                  // 忽略仅仅是移入子卡片时触发的离开事件。
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDragOverKey((k) => (k === key ? null : k))
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  handleDrop(key)
                }}
                className={cn(
                  'flex min-h-0 flex-col gap-0.5 border-t-[0.5px] px-1 pb-1 pt-1 transition-colors',
                  !lastCol && 'border-r-[0.5px] border-r-border/50',
                  lastRow && 'border-b-[0.5px]',
                  !inMonth && 'bg-sidebar/50',
                  dragOverKey === key && 'drop-target',
                )}
              >
                <div className="flex shrink-0 items-center justify-end">
                  {isToday ? (
                    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-sm font-semibold tabular-nums text-primary-foreground">
                      {d.getDate()}
                    </span>
                  ) : (
                    <span
                      className={cn(
                        'inline-flex h-6 items-center whitespace-nowrap px-1.5 text-sm tabular-nums',
                        !inMonth || isPast ? 'text-muted-foreground' : 'text-foreground',
                      )}
                    >
                      {d.getDate() === 1 ? (
                        <>
                          <span className="max-sm:hidden">{format(d, 'M月')}</span>
                          {d.getDate()}
                          <span className="max-sm:hidden">日</span>
                        </>
                      ) : (
                        d.getDate()
                      )}
                    </span>
                  )}
                </div>
                {evs.length > 0 ? (
                  <div className="min-h-0 flex-1 space-y-1 overflow-y-auto [scrollbar-width:thin]">
                    {evs.map((e, j) => (
                      <EventChip
                        key={j}
                        e={e}
                        // 过去日期上未完成的任务就是逾期，要醒目；已完成的才置灰。
                        overdue={isPast && !e.done}
                        onClick={() => openTodo(e.todoId)}
                        onDragStart={() => {
                          dragRef.current = {
                            projectId: e.project.id,
                            todoId: e.todoId,
                            title: e.title,
                            fromKey: key,
                          }
                        }}
                        onDragEnd={() => {
                          dragRef.current = null
                          setDragOverKey(null)
                        }}
                      />
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/** 迷你月份选择器的日期格，当天有任务时带一个圆点。 */
function DayWithDot(props: ComponentProps<typeof CalendarDayButton>) {
  const m = props.modifiers as Record<string, boolean | undefined>
  return (
    <span className="relative flex h-full w-full items-center justify-center">
      <CalendarDayButton {...props} />
      {m.hasTodo ? (
        <span
          aria-hidden
          className="pointer-events-none absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-muted-foreground"
        />
      ) : null}
    </span>
  )
}

function EventChip({
  e,
  overdue,
  onClick,
  onDragStart,
  onDragEnd,
}: {
  e: EventItem
  overdue: boolean
  onClick: () => void
  onDragStart: () => void
  onDragEnd: () => void
}) {
  // 三种样式共用：把任务拖到另一天即改截止日期。
  const dragProps = {
    draggable: true,
    onDragStart: (ev: React.DragEvent) => {
      ev.dataTransfer.effectAllowed = 'move'
      // Safari 不带数据时不会开始拖动。
      ev.dataTransfer.setData('text/plain', '')
      onDragStart()
    },
    onDragEnd,
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={`${e.title}（${e.project.title || '未命名项目'}）`}
      {...dragProps}
      className={cn(
        'flex w-full items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-left text-xs transition-colors hover:bg-hover focus-ring',
        e.done && 'opacity-50',
      )}
    >
      <span
        aria-hidden
        className="size-1.5 shrink-0 rounded-full"
        style={{ background: e.project.color }}
      />
      <span
        className={cn(
          'min-w-0 flex-1 truncate text-foreground',
          overdue && 'text-destructive',
          e.done && 'line-through',
        )}
      >
        {e.title}
      </span>
    </button>
  )
}
