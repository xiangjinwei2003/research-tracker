import { uid } from '@/shared/lib/id'
import { SCHEMA_VERSION } from '@/data/normalize'
import { unlockPersistWrites } from '@/data/persist'
import { makeUndo, assertNever, pushUndo } from './helpers'
import type { HistorySlice, SliceCreator } from './types'

export const createHistorySlice: SliceCreator<HistorySlice> = (set, get) => ({
  version: SCHEMA_VERSION,
  undoStack: [],

  replaceState: (next) => {
    const prev = {
      projects: get().projects,
      inbox: get().inbox,
      sessions: get().sessions,
      notes: get().notes,
      reviews: get().reviews,
      version: get().version,
    }
    const entry = makeUndo({ kind: 'replace-state', prev }, '已替换全部数据')
    unlockPersistWrites()
    // 进行中的倒计时在导入后保留，它不属于 AppState。
    set((s) => ({
      projects: next.projects,
      inbox: next.inbox,
      sessions: next.sessions,
      notes: next.notes,
      reviews: next.reviews,
      version: next.version,
      undoStack: pushUndo(s, entry),
    }))
    return entry.token
  },

  clearAll: () => {
    const prev = {
      projects: get().projects,
      inbox: get().inbox,
      sessions: get().sessions,
      notes: get().notes,
      reviews: get().reviews,
      version: get().version,
    }
    const entry = makeUndo(
      { kind: 'clear-all', prev, prevTimer: get().activeTimer },
      '已清空全部数据',
    )
    unlockPersistWrites()
    set((s) => ({
      projects: [],
      inbox: [],
      sessions: [],
      notes: [],
      reviews: [],
      activeTimer: null,
      version: SCHEMA_VERSION,
      undoStack: pushUndo(s, entry),
    }))
    return entry.token
  },

  undo: (token) => {
    const stack = get().undoStack
    // 区分「没有 token」（Cmd+Z，撤销最新的操作）和空字符串 token
    // （没有删除任何内容时返回的无操作 token），避免 undo('')
    // 误撤销最新的操作。
    const entry = token !== undefined ? stack.find((e) => e.token === token) : stack[0]
    if (!entry) return null
    set((s) => {
      const rest = s.undoStack.filter((e) => e.token !== entry.token)
      switch (entry.kind) {
        case 'project-removed': {
          const next = [...s.projects]
          next.splice(Math.min(entry.index, next.length), 0, entry.project)
          return { projects: next, undoStack: rest }
        }
        case 'project-archived': {
          return {
            projects: s.projects.map((p) =>
              p.id === entry.id ? { ...p, archived: entry.prevArchived } : p,
            ),
            undoStack: rest,
          }
        }
        case 'todo-removed': {
          if (entry.projectId === null) {
            const inbox = [...s.inbox]
            inbox.splice(Math.min(entry.index, inbox.length), 0, entry.todo)
            return { inbox, undoStack: rest }
          }
          return {
            projects: s.projects.map((p) => {
              if (p.id !== entry.projectId) return p
              const next = [...p.todos]
              next.splice(Math.min(entry.index, next.length), 0, entry.todo)
              return { ...p, todos: next }
            }),
            undoStack: rest,
          }
        }
        case 'session-removed': {
          const next = [...s.sessions]
          next.splice(Math.min(entry.index, next.length), 0, entry.session)
          return { sessions: next, undoStack: rest }
        }
        case 'note-removed': {
          // 删除后同一个 id 可能已被新笔记占用（今天第一条用预留 id 建立），恢复时换一个 id，
          // 否则两条同 id 的笔记会被一起改写、一起删除。
          const restored = s.notes.some((n) => n.id === entry.note.id)
            ? { ...entry.note, id: uid() }
            : entry.note
          const next = [...s.notes]
          next.splice(Math.min(entry.index, next.length), 0, restored)
          return { notes: next, undoStack: rest }
        }
        case 'replace-state': {
          return {
            projects: entry.prev.projects,
            inbox: entry.prev.inbox,
            sessions: entry.prev.sessions,
            notes: entry.prev.notes,
            reviews: entry.prev.reviews,
            version: entry.prev.version,
            undoStack: rest,
          }
        }
        case 'clear-all': {
          return {
            projects: entry.prev.projects,
            inbox: entry.prev.inbox,
            sessions: entry.prev.sessions,
            notes: entry.prev.notes,
            reviews: entry.prev.reviews,
            version: entry.prev.version,
            activeTimer: entry.prevTimer,
            undoStack: rest,
          }
        }
        default:
          return assertNever(entry)
      }
    })
    return entry
  },
})
