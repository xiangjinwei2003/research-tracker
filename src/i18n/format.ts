import { dueTone, parse, weeksAhead, daysBetween, type DueTone } from '@/lib/date'
import { languageTag, locale, t } from './index'

/** 按当前语言显示日期、时刻与时长。日期参数一律是 YYYY-MM-DD，不合法时返回空字符串。 */

const formatters = new Map<string, Intl.DateTimeFormat>()

/** Intl.DateTimeFormat 的创建开销大，按语言与格式各建一次。 */
function dates(name: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const tag = languageTag()
  const key = `${tag} ${name}`
  let found = formatters.get(key)
  if (!found) formatters.set(key, (found = new Intl.DateTimeFormat(tag, options)))
  return found
}

function show(iso: string, name: string, options: Intl.DateTimeFormatOptions): string {
  const d = parse(iso)
  return d ? dates(name, options).format(d) : ''
}

const MONTH = () => (locale() === 'zh' ? 'long' : 'short')

/** 12月31日 / Dec 31 */
export const monthDay = (iso: string): string =>
  show(iso, 'monthDay', { month: MONTH(), day: 'numeric' })

/** 周四 / Thu */
export const weekday = (iso: string): string => show(iso, 'weekday', { weekday: 'short' })

/** 12月31日 周四 / Thu, Dec 31 */
export function dayTitle(iso: string): string {
  if (locale() === 'zh') return parse(iso) ? `${monthDay(iso)} ${weekday(iso)}` : ''
  return show(iso, 'dayTitle', { weekday: 'short', month: 'short', day: 'numeric' })
}

/** 2026年12月 / December 2026 */
export const monthTitle = (d: Date): string =>
  dates('monthTitle', { year: 'numeric', month: 'long' }).format(d)

/** 12月 / Dec */
export const monthName = (iso: string): string => show(iso, 'monthName', { month: 'short' })

/** 13:05 */
export function clock(epochMs: number): string {
  const d = new Date(epochMs)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 列表里的截止日期：逾期写天数，两周内写星期，更远写月日。没有日期返回 null。 */
export function dueText(iso: string, todayIso: string): { text: string; tone: DueTone } | null {
  const tone = dueTone(iso, todayIso)
  if (!tone) return null
  const days = daysBetween(todayIso, iso)
  if (tone === 'overdue') return { text: t('date.overdue', { count: -days }), tone }
  if (days === 0) return { text: t('date.today'), tone }
  if (days === 1) return { text: t('date.tomorrow'), tone }
  const weeks = weeksAhead(iso, todayIso)
  if (weeks === 0) return { text: weekday(iso), tone }
  if (weeks === 1) return { text: t('date.nextWeek', { day: weekday(iso) }), tone }
  return { text: monthDay(iso), tone }
}

/** 时长的数值与单位：不足一小时为分钟，否则为小时，最多一位小数。 */
export function durationParts(minutes: number): { value: string; unit: string } {
  if (minutes < 60) return { value: String(minutes), unit: t('date.minutes') }
  return { value: String(Math.round((minutes / 60) * 10) / 10), unit: t('date.hours') }
}

/** 45 分钟、1.5 小时 / 45 min、1.5 h */
export function duration(minutes: number): string {
  const { value, unit } = durationParts(minutes)
  return `${value} ${unit}`
}

/** +12%、−38%、0%。负号用 U+2212，与加号和数字同宽同高。 */
export function signedPercent(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value)}%`
}
