import {
  addDays,
  differenceInCalendarDays,
  differenceInCalendarWeeks,
  isValid,
  parseISO,
  startOfWeek,
} from 'date-fns'

/**
 * 日期运算。日期一律用本地日历的 YYYY-MM-DD 字符串；显示用的文字在 i18n/format.ts。
 * 组件里要「今天」用 data/clock.ts 的 useToday，跨过午夜时会更新。
 */

const two = (n: number) => String(n).padStart(2, '0')

export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

/** YYYY-MM-DD HH:mm */
export function isoMinute(ms: number): string {
  const d = new Date(ms)
  return `${isoDay(d)} ${two(d.getHours())}:${two(d.getMinutes())}`
}

export function today(): string {
  return isoDay(new Date())
}

export function parse(iso: string): Date | null {
  if (!iso) return null
  const d = parseISO(iso)
  return isValid(d) ? d : null
}

/** `iso` 之后 `days` 天。`iso` 必须是合法日期。 */
export function shiftDay(iso: string, days: number): string {
  return isoDay(addDays(parseISO(iso), days))
}

/** 两个 ISO 日期之间的天数（b - a）。 */
export function daysBetween(aIso: string, bIso: string): number {
  const a = parse(aIso)
  const b = parse(bIso)
  if (!a || !b) return 0
  return differenceInCalendarDays(b, a)
}

/** `d` 所在周的周一 00:00（应用内的周统一从周一开始）。 */
export function weekStart(d: Date): Date {
  return startOfWeek(d, { weekStartsOn: 1 })
}

/** `iso` 在 `todayIso` 之后第几周：0 为本周，1 为下周，过去为负数。 */
export function weeksAhead(iso: string, todayIso: string): number {
  return differenceInCalendarWeeks(parseISO(iso), parseISO(todayIso), { weekStartsOn: 1 })
}

export type DueTone = 'overdue' | 'today' | 'soon' | 'later'

/** 截止日期的紧迫程度：逾期、今天、两周内、更远。没有日期返回 null。 */
export function dueTone(iso: string, todayIso: string): DueTone | null {
  if (!parse(iso) || !parse(todayIso)) return null
  const days = daysBetween(todayIso, iso)
  if (days < 0) return 'overdue'
  if (days === 0) return 'today'
  return days < 14 ? 'soon' : 'later'
}
