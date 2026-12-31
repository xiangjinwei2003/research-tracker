import { useSyncExternalStore } from 'react'
import { t } from '@/i18n'

/**
 * sample 能力：用查看者自己的 Claude 账号调用 Claude，计入套餐用量。启动时异步取得，
 * 取得之前和网页版、没有这个能力的环境都为 null，界面里不显示调用 Claude 的操作。
 * 组件用 useSample 订阅，取得后自动重新渲染。
 */
export type SampleFn = ClaudeCapabilityMap['sample']

let current: SampleFn | null = null
const listeners = new Set<() => void>()

export function setSample(sample: SampleFn | null): void {
  current = sample
  for (const fn of listeners) fn()
}

export function getSample(): SampleFn | null {
  return current
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useSample(): SampleFn | null {
  return useSyncExternalStore(subscribe, getSample, () => null)
}

/** 调用失败时给用户看的说明。`fatal` 表示这次打开期间都不能再用。 */
export function sampleError(err: unknown): { message: string; fatal: boolean } {
  const { code, reason } = (err ?? {}) as { code?: string; reason?: string }
  switch (code) {
    case 'not_granted':
      return { message: t('ai.notGranted'), fatal: true }
    case 'sampling_disabled':
    case 'not_declared':
    case 'capability_disabled':
    case 'capability_removed':
      return { message: t('ai.unavailable'), fatal: true }
    case 'tools_unavailable':
      return { message: t('ai.noTools'), fatal: false }
    case 'rate_limited':
      return {
        message: reason === 'usage_limit' ? t('ai.usageLimit') : t('ai.rateLimited'),
        fatal: false,
      }
    case 'session_expired':
      return { message: t('ai.expired'), fatal: false }
    case 'prompt_too_large':
      return { message: t('ai.tooLong'), fatal: false }
    case 'refused':
      return { message: t('ai.refused'), fatal: false }
    case 'empty_completion':
      return { message: t('ai.empty'), fatal: false }
    default:
      return { message: t('ai.failed'), fatal: false }
  }
}
