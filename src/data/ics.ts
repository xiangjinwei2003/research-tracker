import type { CalendarSnapshot } from './calendarSnapshot'

/**
 * 用于 苹果日历订阅的 RFC 5545 日历。纯函数：Vercel 函数与测试调用同一份代码。只导入类型（原因见 calendarSnapshot.ts）。
 *
 * 每个有截止日期且未完成的任务生成一个全天事件。已完成的任务和没有截止日期的任务不输出。
 */

export const CALENDAR_NAME = 'Research Tracker'

/** 转义 TEXT 值（RFC 5545 §3.3.11），先处理反斜杠。 */
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n')
}

function utf8Len(cp: number): number {
  if (cp < 0x80) return 1
  if (cp < 0x800) return 2
  if (cp < 0x10000) return 3
  return 4
}

/** 按 75 个八位字节折行（RFC 5545 §3.1）。续行以一个空格开头，该空格计入这 75 个字节。多字节 UTF-8 字符不会被拆开。 */
export function foldLine(line: string): string {
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const n = utf8Len(ch.codePointAt(0)!)
    if (bytes + n > 75) {
      out.push(cur)
      cur = ' '
      bytes = 1
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n')
}

/** 'YYYY-MM-DD' 转为 'YYYYMMDD'，不是真实日历日期时返回 null。 */
export function icsDate(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return `${m[1]}${m[2]}${m[3]}`
}

/** 'YYYYMMDD' 日期的后一天，格式相同。全天事件的 DTEND 为不含当天的结束日。 */
function nextDay(ymd: string): string {
  const dt = new Date(
    Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)) + 1),
  )
  const p = (n: number) => String(n).padStart(2, '0')
  return `${dt.getUTCFullYear()}${p(dt.getUTCMonth() + 1)}${p(dt.getUTCDate())}`
}

function icsStamp(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
}

/** 每个任务对应固定的值，修改截止日期时更新的是同一个事件。 */
export function eventUid(projectId: string, todoId: string): string {
  return `${projectId}.${todoId}@research-tracker`
}

/** 未加入项目的任务（projectId 为 ''）只写任务名。 */
export function eventSummary(t: { projectId: string; project: string; title: string }): string {
  const title = t.title || '未命名'
  return t.projectId ? `[${t.project || '未命名项目'}] ${title}` : title
}

export function buildIcs(snapshot: CalendarSnapshot, updatedAt: Date): string {
  const stamp = icsStamp(updatedAt)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Research Tracker//Calendar Subscription//ZH',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(CALENDAR_NAME)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT5M',
    'X-PUBLISHED-TTL:PT5M',
  ]
  for (const t of snapshot.todos) {
    if (t.done) continue
    const start = icsDate(t.due)
    if (!start) continue
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(eventUid(t.projectId, t.id))}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${nextDay(start)}`,
      `SUMMARY:${escapeText(eventSummary(t))}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(foldLine).join('\r\n') + '\r\n'
}
