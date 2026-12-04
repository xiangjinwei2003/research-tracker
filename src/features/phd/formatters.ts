import { format, isValid } from 'date-fns'
import type { ReviewStatus } from '@/data/types'

/** 保存的时间可能被手工改过；不是合法日期时显示「时间未知」，不让 format 抛错。 */
export function fmtTime(iso: string): string {
  const d = new Date(iso)
  return isValid(d) ? format(d, 'M月d日 HH:mm') : '时间未知'
}

/** 评估状态的颜色：符合进度 success，有风险 today，偏离 destructive。 */
export const STATUS_TONE: Record<ReviewStatus, string> = {
  符合进度: 'text-success',
  有风险: 'text-today',
  偏离: 'text-destructive',
}
