import { type FocusSession } from '@/data/types'
import { uid } from '@/shared/lib/id'
import { makeUndo, pushUndo } from './helpers'
import type { SessionsSlice, SliceCreator } from './types'

export const createSessionsSlice: SliceCreator<SessionsSlice> = (set, get) => ({
  sessions: [],
  activeTimer: null,

  startTimer: ({ plannedMin, projectId, todoId }) => {
    // Record (or discard, if <1min) whatever countdown is already running.
    get().completeTimer({ early: true })
    const project = projectId ? get().projects.find((p) => p.id === projectId) : undefined
    const todo = todoId ? project?.todos.find((t) => t.id === todoId) : undefined
    set({
      activeTimer: {
        startedAt: Date.now(),
        plannedMin,
        projectId,
        todoId,
        // Snapshots keep 回顾 meaningful even after the project/todo is gone.
        projectTitle: project?.title,
        todoTitle: todo?.title,
        color: project?.color,
      },
    })
  },

  completeTimer: (opts) => {
    const at = get().activeTimer
    if (!at) return null
    if (get().sessions.some((s) => s.startedAt === at.startedAt)) {
      set({ activeTimer: null })
      return null
    }
    const plannedEnd = at.startedAt + at.plannedMin * 60_000
    // An `early` stop at/after the planned end still counts as completed.
    const early = !!opts?.early && Date.now() < plannedEnd
    const endedAt = early ? Date.now() : plannedEnd
    if (endedAt - at.startedAt < 60_000) {
      set({ activeTimer: null })
      return null
    }
    const session: FocusSession = {
      id: uid(),
      plannedMin: at.plannedMin,
      startedAt: at.startedAt,
      endedAt,
      completed: !early,
      projectId: at.projectId,
      todoId: at.todoId,
      projectTitle: at.projectTitle,
      todoTitle: at.todoTitle,
      color: at.color,
    }
    set((s) => ({ sessions: [session, ...s.sessions], activeTimer: null }))
    return session
  },

  cancelTimer: () => {
    set({ activeTimer: null })
  },

  addManualSession: ({ startedAt, endedAt, projectId, todoId, label, note }) => {
    if (!(endedAt - startedAt >= 60_000)) {
      throw new Error(`addManualSession: invalid span ${startedAt}..${endedAt}`)
    }
    const project = projectId ? get().projects.find((p) => p.id === projectId) : undefined
    const todo = todoId ? project?.todos.find((t) => t.id === todoId) : undefined
    const session: FocusSession = {
      id: uid(),
      plannedMin: Math.round((endedAt - startedAt) / 60_000),
      startedAt,
      endedAt,
      completed: true,
      manual: true,
      projectId: project?.id,
      todoId: todo?.id,
      projectTitle: project?.title,
      todoTitle: todo?.title,
      color: project?.color,
    }
    if (!project && label?.trim()) session.label = label.trim()
    if (note?.trim()) session.note = note.trim()
    set((s) => {
      const at = s.sessions.findIndex((x) => x.startedAt < startedAt)
      const next = [...s.sessions]
      next.splice(at === -1 ? next.length : at, 0, session)
      return { sessions: next }
    })
    return session
  },

  removeSession: (id) => {
    const idx = get().sessions.findIndex((x) => x.id === id)
    if (idx === -1) return ''
    const session = get().sessions[idx]
    const entry = makeUndo({ kind: 'session-removed', session, index: idx }, '已删除专注记录')
    set((s) => ({
      sessions: s.sessions.filter((x) => x.id !== id),
      undoStack: pushUndo(s, entry),
    }))
    return entry.token
  },
})
