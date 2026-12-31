import { visibleTodos, type PlacedTodo } from '@/data/selectors'
import type { AppState } from '@/data/types'
import { isoDay, parse } from '@/lib/date'

/** 日期所在的月份，YYYY-MM。 */
export const monthOf = (iso: string): string => iso.slice(0, 7)

export function shiftMonth(month: string, by: number): string {
  const [year, index] = month.split('-').map(Number)
  return monthOf(isoDay(new Date(year, index - 1 + by, 1)))
}

/** 覆盖一个月的整周，周日为第一列。 */
export function monthDays(month: string): string[] {
  const [year, index] = month.split('-').map(Number)
  const lead = new Date(year, index - 1, 1).getDay()
  const length = new Date(year, index, 0).getDate()
  const cells = Math.ceil((lead + length) / 7) * 7
  return Array.from({ length: cells }, (_, i) => isoDay(new Date(year, index - 1, 1 - lead + i)))
}

/** 有截止日期的任务按日期分组，每天未完成的在前。 */
export function todosByDay(state: Pick<AppState, 'projects' | 'inbox'>): Map<string, PlacedTodo[]> {
  const days = new Map<string, PlacedTodo[]>()
  for (const item of visibleTodos(state)) {
    const date = item.todo.endDate
    if (!parse(date)) continue
    const list = days.get(date)
    if (list) list.push(item)
    else days.set(date, [item])
  }
  for (const list of days.values()) list.sort((a, b) => Number(a.todo.done) - Number(b.todo.done))
  return days
}

/** 逾期未完成的任务数与最早的日期。 */
export function overdue(
  days: Map<string, PlacedTodo[]>,
  today: string,
): { count: number; first: string | null } {
  let count = 0
  let first: string | null = null
  for (const [date, items] of days) {
    if (date >= today) continue
    const open = items.filter((x) => !x.todo.done).length
    if (!open) continue
    count += open
    if (first === null || date < first) first = date
  }
  return { count, first }
}
