import { uid } from '@/lib/id'
import { SCHEMA_VERSION } from '@/data/normalize'
import { unlockPersistWrites } from '@/data/persist'
import { emptyData, pickData } from '@/data/state'
import { makeUndo, assertNever, insertAt, pushUndo } from './helpers'
import type { HistorySlice, SliceCreator, Store, UndoEntry } from './types'

export const createHistorySlice: SliceCreator<HistorySlice> = (set, get) => ({
  version: SCHEMA_VERSION,
  undoStack: [],

  replaceState: (next) => {
    const entry = makeUndo({ kind: 'replace-state', prev: pickData(get()) })
    unlockPersistWrites()
    // 进行中的倒计时在导入后保留，它不属于 AppState。
    set((s) => ({ ...pickData(next), undoStack: pushUndo(s, entry) }))
    return entry.token
  },

  clearAll: () => {
    const entry = makeUndo({
      kind: 'clear-all',
      prev: pickData(get()),
      prevTimer: get().activeTimer,
    })
    unlockPersistWrites()
    set((s) => ({ ...emptyData(), activeTimer: null, undoStack: pushUndo(s, entry) }))
    return entry.token
  },

  undo: (token) => {
    const stack = get().undoStack
    // 没有传 token 是 ⌘Z，撤销最新的一次；空字符串是「没有删除任何内容」时返回的 token，不撤销。
    const entry = token !== undefined ? stack.find((e) => e.token === token) : stack[0]
    if (!entry) return null
    set((s) => ({
      ...restore(s, entry),
      undoStack: s.undoStack.filter((e) => e.token !== entry.token),
    }))
    return entry
  },
})

/** 一次操作撤销后要写回的部分。 */
function restore(s: Store, entry: UndoEntry): Partial<Store> {
  switch (entry.kind) {
    case 'project-removed':
      return { projects: insertAt(s.projects, entry.index, entry.project) }
    case 'project-archived':
      return {
        projects: s.projects.map((p) =>
          p.id === entry.id ? { ...p, archived: entry.prevArchived } : p,
        ),
      }
    case 'todo-removed':
      if (entry.projectId === null) return { inbox: insertAt(s.inbox, entry.index, entry.todo) }
      return {
        projects: s.projects.map((p) =>
          p.id === entry.projectId
            ? { ...p, todos: insertAt(p.todos, entry.index, entry.todo) }
            : p,
        ),
      }
    case 'session-removed':
      return { sessions: insertAt(s.sessions, entry.index, entry.session) }
    case 'note-removed': {
      // 删除后同一个 id 可能已被新笔记占用（今天第一条用预留 id 建立），恢复时换一个 id，
      // 否则两条同 id 的笔记会被一起改写、一起删除。
      const taken = s.notes.some((n) => n.id === entry.note.id)
      const note = taken ? { ...entry.note, id: uid() } : entry.note
      return { notes: insertAt(s.notes, entry.index, note) }
    }
    case 'replace-state':
      return pickData(entry.prev)
    case 'clear-all':
      return { ...pickData(entry.prev), activeTimer: entry.prevTimer }
    default:
      return assertNever(entry)
  }
}
