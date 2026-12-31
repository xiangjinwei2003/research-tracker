import { type FocusSession } from '@/data/types'
import { uid } from '@/shared/lib/id'
import { findTodo } from '@/data/selectors'
import { makeUndo, pushUndo } from './helpers'
import type { SessionsSlice, SliceCreator } from './types'

export const createSessionsSlice: SliceCreator<SessionsSlice> = (set, get) => ({
  sessions: [],
  activeTimer: null,

  startTimer: ({ plannedMin, projectId, todoId }) => {
    // 记录当前正在运行的倒计时；不足 1 分钟则丢弃。
    get().completeTimer({ early: true })
    const project = projectId ? get().projects.find((p) => p.id === projectId) : undefined
    const todo = todoId ? findTodo(get(), todoId)?.todo : undefined
    set({
      activeTimer: {
        startedAt: Date.now(),
        plannedMin,
        projectId,
        todoId,
        // 快照使回顾在项目或任务被删除后仍有意义。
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
    // 在计划结束时刻或之后触发的 `early` 停止仍记为已完成。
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
