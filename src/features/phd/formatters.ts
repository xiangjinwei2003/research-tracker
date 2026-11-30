import { addDays, format, isValid } from 'date-fns'

/** 「11月23日至29日」；跨月时写全两端的月份。 */
export function weekLabel(start: Date): string {
  const end = addDays(start, 6)
  const tail = end.getMonth() === start.getMonth() ? format(end, 'd日') : format(end, 'M月d日')
  return `${format(start, 'M月d日')}至${tail}`
}

/** 保存的时间可能被手工改过；不是合法日期时显示「时间未知」，不让 format 抛错。 */
export function fmtTime(iso: string): string {
  const d = new Date(iso)
  return isValid(d) ? format(d, 'M月d日 HH:mm') : '时间未知'
}
