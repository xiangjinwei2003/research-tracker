import { useSyncExternalStore } from 'react'

/**
 * 本机界面偏好：存在 localStorage，不进数据文件，不随导出走。
 * 读写失败（隐私模式、空间不足）只影响下次打开时的初始状态，这次打开期间照常生效，所以只记日志。
 */
export interface Preference<T> {
  get: () => T
  set: (value: T) => void
  subscribe: (fn: () => void) => () => void
}

interface Codec<T> {
  /** 没有存过、或存的内容不认识时返回初始值。 */
  parse: (raw: string | null) => T
  format: (value: T) => string
}

export function createPreference<T>(key: string, codec: Codec<T>): Preference<T> {
  const listeners = new Set<() => void>()
  let cached: { value: T } | null = null

  const get = (): T => {
    if (!cached) cached = { value: codec.parse(readRaw(key)) }
    return cached.value
  }

  return {
    get,
    set: (value) => {
      if (Object.is(get(), value)) return
      cached = { value }
      writeRaw(key, codec.format(value))
      for (const fn of listeners) fn()
    },
    subscribe: (fn) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
  }
}

/** 开关类偏好，存为 1 与 0。 */
export function createFlag(key: string, initial: boolean): Preference<boolean> {
  return createPreference(key, {
    parse: (raw) => (raw === null ? initial : raw === '1'),
    format: (on) => (on ? '1' : '0'),
  })
}

export function usePreference<T>(pref: Preference<T>): T {
  return useSyncExternalStore(pref.subscribe, pref.get, pref.get)
}

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeRaw(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch (err) {
    console.warn(`[research-tracker] 界面偏好 ${key} 没有保存。`, err)
  }
}
