import type { AppState } from './types'
import { SCHEMA_VERSION } from './normalize'

/**
 * 数据文件里的全部领域字段，只在这里列一次。整体替换、清空、撤销、导出与持久化都用这里的函数，
 * 增加字段时改 types.ts 的 AppState 与这里的 emptyData，漏改时类型检查不通过。
 */
export function emptyData(): AppState {
  return {
    projects: [],
    inbox: [],
    sessions: [],
    notes: [],
    reviews: [],
    version: SCHEMA_VERSION,
  }
}

const KEYS = Object.keys(emptyData()) as (keyof AppState)[]

/** 从更大的对象（store）里取出领域数据。 */
export function pickData(source: AppState): AppState {
  return Object.fromEntries(KEYS.map((key) => [key, source[key]])) as unknown as AppState
}

/** 是否没有任何内容。 */
export function isEmptyData(source: AppState): boolean {
  return KEYS.every((key) => {
    const value = source[key]
    return !Array.isArray(value) || value.length === 0
  })
}
