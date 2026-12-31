import type { ReviewStatus } from '@/data/types'
import { t } from '@/i18n'
import { clock, monthDay } from '@/i18n/format'
import { isoDay } from '@/lib/date'
import { weeksUntil } from './mentorPrompt'

/** 12月31日 13:05。保存的时间可能被手工改过，不是合法日期时为空。 */
export function when(iso: string): string {
  const ms = Date.parse(iso)
  return Number.isNaN(ms) ? '' : `${monthDay(isoDay(new Date(ms)))} ${clock(ms)}`
}

/** 离目标月份第一天还有几周。 */
export function countdown(deadline: string, today: string): string {
  const now = new Date(`${today}T00:00`)
  return `${deadline}-01` <= today
    ? t('phd.dueNow')
    : t('phd.weeksLeft', { count: weeksUntil(deadline, now) })
}

/** 评估状态的颜色与文字。状态的取值是保存在数据里的中文。 */
export const STATUS_TONE: Record<ReviewStatus, string> = {
  符合进度: 'text-success',
  有风险: 'text-today',
  偏离: 'text-destructive',
}

export const statusText = (status: ReviewStatus): string => t(`phd.status.${status}`)
