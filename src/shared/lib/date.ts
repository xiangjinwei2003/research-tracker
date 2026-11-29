import {
  differenceInCalendarDays,
  differenceInCalendarWeeks,
  format,
  parseISO,
  isValid,
  startOfWeek,
  addDays,
} from 'date-fns'

export function today(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

/** 今天之后 `days` 天的 ISO 日期，用作滚动 N 天窗口的上界。 */
export function dateFromToday(days: number): string {
  return format(addDays(new Date(), days), 'yyyy-MM-dd')
}

/** 简短的中文月日，例如 6月7日。 */
export function fmtMD(iso: string): string {
  const d = parse(iso)
  return d ? `${d.getMonth() + 1}月${d.getDate()}日` : ''
}

const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六'] as const

/**
 * 近期日期的相对周标签，例如 本周四 / 下周四 / 下下周一。
 * 周从周一开始。超过下下周时回退为带日期的星期（6月25日周四）。
 * 今天和已逾期的日期由调用方处理；本函数用于将来的日期。
 */
export function weekdayLabel(iso: string, todayIso: string): string {
  const d = parse(iso)
  const base = parse(todayIso) ?? new Date()
  if (!d) return ''
  const wd = `周${WEEKDAY_CN[d.getDay()]}`
  const weeks = differenceInCalendarWeeks(d, base, { weekStartsOn: 1 })
  if (weeks < 0) return `${fmtMD(iso)}${wd}` // 过去的日期：显示具体日期，而不是本周
  if (weeks === 0) return `本${wd}`
  if (weeks === 1) return `下${wd}`
  if (weeks === 2) return `下下${wd}`
  return `${fmtMD(iso)}${wd}`
}

/**
 * 任务行上的截止日期文字：逾期写天数，今天、明天直接写，两周内写相对星期，
 * 更远写月日。没有日期返回 null。
 */
export function dueLabel(
  iso: string,
  todayIso: string,
): { text: string; tone: 'overdue' | 'today' | 'soon' | 'later' } | null {
  const d = parse(iso)
  const base = parse(todayIso)
  if (!d || !base) return null
  const days = differenceInCalendarDays(d, base)
  if (days < 0) return { text: `逾期 ${-days} 天`, tone: 'overdue' }
  if (days === 0) return { text: '今天', tone: 'today' }
  if (days === 1) return { text: '明天', tone: 'soon' }
  if (days < 14) return { text: weekdayLabel(iso, todayIso), tone: 'soon' }
  return { text: fmtMD(iso), tone: 'later' }
}

export function parse(iso: string): Date | null {
  if (!iso) return null
  const d = parseISO(iso)
  return isValid(d) ? d : null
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

/** 时间戳（毫秒）对应的本地 HH:mm，例如 13:05。 */
export function fmtHM(epochMs: number): string {
  return format(new Date(epochMs), 'HH:mm')
}

/** 简短的分钟标签：45m 显示为 45 分钟，90m 显示为 1.5 小时，120m 显示为 2 小时。 */
export function fmtMinutes(min: number): string {
  if (min < 60) return `${min} 分钟`
  const h = min / 60
  const rounded = Math.round(h * 10) / 10
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded} 小时`
}

/** 大号数字的拆分：45 → (45, 分钟)；96 → (1.6, 小时)。 */
export function splitMinutes(min: number): { value: string; unit: string } {
  if (min < 60) return { value: `${min}`, unit: '分钟' }
  const h = Math.round((min / 60) * 10) / 10
  return { value: Number.isInteger(h) ? h.toFixed(0) : `${h}`, unit: '小时' }
}
