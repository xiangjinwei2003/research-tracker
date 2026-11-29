import { PROJECT_COLOR_PRESETS, PROJECT_TAG_ORDER, type Todo } from '@/data/types'
import { uid } from '@/shared/lib/id'
import { stamp, makeUndo, pushUndo, reorderBy } from './helpers'
import type { ProjectsSlice, SliceCreator } from './types'

export const createProjectsSlice: SliceCreator<ProjectsSlice> = (set, get) => ({
  projects: [],

  addProject: (p) => {
    const id = uid()
    const now = stamp()
    set((s) => {
      // Fall back to the next palette hue so a project without an explicit
      // pick still gets a distinct accent instead of an empty color.
      const color =
        p.color || PROJECT_COLOR_PRESETS[s.projects.length % PROJECT_COLOR_PRESETS.length]
      return {
        projects: [
          { ...p, id, color, archived: false, createdAt: now, updatedAt: now },
          ...s.projects,
        ],
      }
    })
    return id
  },

  updateProject: (id, patch) => {
    set((s) => ({
      projects: s.projects.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: stamp() } : p)),
    }))
  },

  removeProject: (id) => {
    const state = get()
    const idx = state.projects.findIndex((p) => p.id === id)
    if (idx === -1) return ''
    const project = state.projects[idx]
    const entry = makeUndo(
      { kind: 'project-removed', project, index: idx },
      `已删除项目「${project.title}」`,
    )
    set((s) => ({
      projects: s.projects.filter((p) => p.id !== id),
      undoStack: pushUndo(s, entry),
    }))
    return entry.token
  },

  archiveProject: (id, archived) => {
    const state = get()
    const cur = state.projects.find((p) => p.id === id)
    if (!cur) return ''
    const prev = cur.archived
    if (prev === archived) return ''
    const entry = makeUndo(
      { kind: 'project-archived', id, prevArchived: prev },
      archived ? `已归档「${cur.title}」` : `已取消归档「${cur.title}」`,
    )
    set((s) => ({
      projects: s.projects.map((p) => (p.id === id ? { ...p, archived, updatedAt: stamp() } : p)),
      undoStack: pushUndo(s, entry),
    }))
    return entry.token
  },

  reorderProjects: (ids) => {
    set((s) => {
      const subset = new Set(ids)
      const queue = reorderBy(
        s.projects.filter((p) => subset.has(p.id)),
        ids,
      )
      let i = 0
      return {
        projects: s.projects.map((p) => (subset.has(p.id) ? queue[i++] : p)),
      }
    })
  },

  toggleProjectTag: (id, tag) => {
    set((s) => ({
      projects: s.projects.map((p) => {
        if (p.id !== id) return p
        const has = p.tags?.includes(tag) ?? false
        const tags = PROJECT_TAG_ORDER.filter((x) =>
          x === tag ? !has : (p.tags?.includes(x) ?? false),
        )
        const next = { ...p, updatedAt: stamp() }
        if (tags.length) next.tags = tags
        else delete next.tags
        return next
      }),
    }))
  },

  addTodo: (projectId, t) => {
    const id = uid()
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id !== projectId
          ? p
          : {
              ...p,
              todos: [
                ...p.todos,
                {
                  id,
                  title: '',
                  // 没选日期就是没有日期，不默认记成今天到期。
                  endDate: '',
                  done: false,
                  stage: p.stage,
                  priority: 'normal',
                  // 调用方没指定优先级的新任务先进待分配组。
                  ...(t?.priority ? {} : { pending: true }),
                  ...t,
                },
              ],
              updatedAt: stamp(),
            },
      ),
    }))
    return id
  },

  updateTodo: (projectId, todoId, patch) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id !== projectId
          ? p
          : {
              ...p,
              todos: p.todos.map((t) => {
                if (t.id !== todoId) return t
                const next = withDoneAt(t, { ...t, ...patch })
                // 指定优先级即离开待分配组。
                if (patch.priority && patch.pending === undefined) delete next.pending
                return next
              }),
              updatedAt: stamp(),
            },
      ),
    }))
  },

  removeTodo: (projectId, todoId) => {
    const state = get()
    const project = state.projects.find((p) => p.id === projectId)
    if (!project) return ''
    const idx = project.todos.findIndex((t) => t.id === todoId)
    if (idx === -1) return ''
    const todo = project.todos[idx]
    const entry = makeUndo(
      { kind: 'todo-removed', projectId, todo, index: idx },
      `已删除任务「${todo.title || '未命名'}」`,
    )
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id !== projectId
          ? p
          : {
              ...p,
              todos: p.todos.filter((t) => t.id !== todoId),
              updatedAt: stamp(),
            },
      ),
      undoStack: pushUndo(s, entry),
    }))
    return entry.token
  },

  moveTodo: (fromProjectId, todoId, toProjectId) => {
    set((s) => {
      const from = s.projects.find((p) => p.id === fromProjectId)
      const to = s.projects.find((p) => p.id === toProjectId)
      const todo = from?.todos.find((t) => t.id === todoId)
      if (!from || !to || !todo || from === to) return {}
      const moved: Todo = to.stages.some((st) => st.id === todo.stage)
        ? todo
        : { ...todo, stage: to.stage }
      const now = stamp()
      return {
        projects: s.projects.map((p) =>
          p === from
            ? { ...p, todos: p.todos.filter((t) => t.id !== todoId), updatedAt: now }
            : p === to
              ? { ...p, todos: [...p.todos, moved], updatedAt: now }
              : p,
        ),
      }
    })
  },

  reorderTodos: (projectId, ids) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id !== projectId ? p : { ...p, todos: reorderBy(p.todos, ids), updatedAt: stamp() },
      ),
    }))
  },

  toggleTodoDone: (projectId, todoId) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.id !== projectId
          ? p
          : {
              ...p,
              todos: p.todos.map((t) =>
                t.id === todoId ? withDoneAt(t, { ...t, done: !t.done }) : t,
              ),
              updatedAt: stamp(),
            },
      ),
    }))
  },
})

/** 勾掉时记下时刻，取消勾选时清除。函数声明，迁移期间也可用。 */
function withDoneAt(before: Todo, after: Todo): Todo {
  if (after.done && !before.done) return { ...after, doneAt: new Date().toISOString() }
  if (!after.done && after.doneAt !== undefined) {
    const { doneAt: _drop, ...rest } = after
    return rest
  }
  return after
}
