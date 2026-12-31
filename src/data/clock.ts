import { useSyncExternalStore } from 'react'
import { today } from '@/lib/date'

/**
 * 全应用共用的时钟。今天的日期跨过午夜、休眠恢复或回到窗口时更新；整秒时钟只在有人订阅时运行。
 */

const hasDocument = typeof document !== 'undefined' && typeof window !== 'undefined'

/* 今天 */

let currentDay = today()
let midnight: ReturnType<typeof setTimeout> | null = null
const dayListeners = new Set<() => void>()

function msToMidnight(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return next.getTime() - now.getTime()
}

function refreshDay(): void {
  scheduleMidnight()
  const day = today()
  if (day === currentDay) return
  currentDay = day
  for (const fn of dayListeners) fn()
}

function scheduleMidnight(): void {
  if (midnight !== null) clearTimeout(midnight)
  midnight = setTimeout(refreshDay, msToMidnight() + 50)
}

function subscribeDay(fn: () => void): () => void {
  if (dayListeners.size === 0) {
    refreshDay()
    if (hasDocument) {
      document.addEventListener('visibilitychange', refreshDay)
      window.addEventListener('focus', refreshDay)
    }
  }
  dayListeners.add(fn)
  return () => {
    dayListeners.delete(fn)
    if (dayListeners.size > 0) return
    if (midnight !== null) clearTimeout(midnight)
    midnight = null
    if (hasDocument) {
      document.removeEventListener('visibilitychange', refreshDay)
      window.removeEventListener('focus', refreshDay)
    }
  }
}

/** 今天的日期（YYYY-MM-DD），日期变化时重新渲染。 */
export function useToday(): string {
  return useSyncExternalStore(
    subscribeDay,
    () => currentDay,
    () => currentDay,
  )
}

/* 整秒 */

let second = Date.now()
let ticker: ReturnType<typeof setTimeout> | null = null
const secondListeners = new Set<() => void>()

function tick(): void {
  second = Date.now()
  ticker = setTimeout(tick, 1000 - (second % 1000))
  for (const fn of secondListeners) fn()
}

/** 每个整秒调用一次，返回取消函数。 */
export function subscribeSecond(fn: () => void): () => void {
  secondListeners.add(fn)
  if (ticker === null) tick()
  return () => {
    secondListeners.delete(fn)
    if (secondListeners.size > 0 || ticker === null) return
    clearTimeout(ticker)
    ticker = null
  }
}

const noSubscription = () => () => undefined

/** 当前时刻，`active` 时每个整秒更新。 */
export function useNow(active: boolean): number {
  return useSyncExternalStore(
    active ? subscribeSecond : noSubscription,
    () => second,
    () => second,
  )
}
