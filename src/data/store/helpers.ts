import { uid } from '@/lib/id'
import type { UndoEntry, UndoKind } from './types'

export const stamp = (): string => new Date().toISOString()

export function makeUndo(kind: UndoKind): UndoEntry {
  return { ...kind, token: uid() }
}

/** 穷尽性检查：以后新增的变体如果没有对应的 switch 分支，编译会失败。 */
export function assertNever(x: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(x)}`)
}

export function pushUndo(state: { undoStack: UndoEntry[] }, entry: UndoEntry): UndoEntry[] {
  return [entry, ...state.undoStack].slice(0, 20)
}

/** 按 `ids` 的顺序重排 `list`：先按 `ids` 的顺序放置条目（重复和未知的 id 忽略），然后把 id 不在 `ids` 中的条目按原有相对顺序追加在后面。纯函数，任务排序和阶段排序共用。 */
export function reorderBy<T extends { id: string }>(list: T[], ids: string[]): T[] {
  const byId = new Map(list.map((x) => [x.id, x]))
  const seen = new Set<string>()
  const next: T[] = []
  for (const id of ids) {
    const item = byId.get(id)
    if (item && !seen.has(id)) {
      next.push(item)
      seen.add(id)
    }
  }
  for (const x of list) if (!seen.has(x.id)) next.push(x)
  return next
}

/** 在 `index` 处插入，超出末尾时放在最后。返回新数组。 */
export function insertAt<T>(list: T[], index: number, item: T): T[] {
  const next = [...list]
  next.splice(Math.min(index, next.length), 0, item)
  return next
}

/** `patch` 里是否有与现值不同的字段。没有时不改 store，也就不会重新渲染和写存储。 */
export function changes<T extends object>(current: T, patch: Partial<T>): boolean {
  return (Object.keys(patch) as (keyof T)[]).some((key) => !Object.is(current[key], patch[key]))
}
