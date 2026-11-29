import { uid } from '@/shared/lib/id'
import type { UndoEntry, UndoKind } from './types'

export const stamp = (): string => new Date().toISOString()

export function makeUndo(kind: UndoKind, label: string): UndoEntry {
  return { ...kind, token: uid(), label }
}

/** Exhaustiveness guard: a future variant without a switch case fails to compile. */
export function assertNever(x: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(x)}`)
}

export function pushUndo(state: { undoStack: UndoEntry[] }, entry: UndoEntry): UndoEntry[] {
  return [entry, ...state.undoStack].slice(0, 20)
}

/**
 * Reorder `list` to follow `ids`: items are placed in `ids` order (duplicates
 * and unknown ids ignored), then any item whose id is missing from `ids` is
 * appended in its original relative order. Pure; shared by todo + stage reorder.
 */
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
