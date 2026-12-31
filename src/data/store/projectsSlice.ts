import { PROJECT_COLOR_PRESETS, PROJECT_TAG_ORDER, type Project, type Todo } from '@/data/types'
import { uid } from '@/shared/lib/id'
import { stamp, makeUndo, pushUndo, reorderBy } from './helpers'
import type { ProjectsSlice, SliceCreator } from './types'
import { findTodo } from '@/data/selectors'

export const createProjectsSlice: SliceCreator<ProjectsSlice> = (set, get) => ({
  projects: [],
  inbox: [],

  addProject: (p) => {
    const id = uid()
    const now = stamp()
    set((s) => {
      // 回退到调色板中的下一个色相，使没有显式选色的项目
      // 也能得到不同的强调色，而不是空颜色。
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
    const create = (stage: string): Todo => ({
      id,
      title: '',
      // 没选日期就是没有日期，不默认记成今天到期。
      endDate: '',
      done: false,
      stage,
      priority: 'normal',
      // 调用方没指定优先级的新任务先进待分配组。
      ...(t?.priority ? {} : { pending: true }),
      ...t,
    })
    set((s) =>
      projectId === null
        ? { inbox: [...s.inbox, create('')] }
        : {
            projects: s.projects.map((p) =>
              p.id !== projectId
                ? p
                : { ...p, todos: [...p.todos, create(p.stage)], updatedAt: stamp() },
            ),
          },
    )
    return id
  },

  updateTodo: (todoId, patch) => {
    set((s) =>
      mapTodo(s, todoId, (t) => {
        const next = withDoneAt(t, { ...t, ...patch })
        // 指定优先级即离开待分配组。
        if (patch.priority && patch.pending === undefined) delete next.pending
        return next
      }),
    )
  },

  removeTodo: (todoId) => {
    const found = findTodo(get(), todoId)
    if (!found) return ''
    const { project, todo } = found
    const entry = makeUndo(
      {
        kind: 'todo-removed',
        projectId: project?.id ?? null,
        todo,
        index: (project?.todos ?? get().inbox).indexOf(todo),
      },
      `已删除任务「${todo.title || '未命名'}」`,
    )
    set((s) => ({
      ...withoutTodo(s, todoId),
      undoStack: pushUndo(s, entry),
    }))
    return entry.token
  },

  moveTodo: (todoId, toProjectId) => {
    set((s) => {
      const found = findTodo(s, todoId)
      if (!found || (found.project?.id ?? null) === toProjectId) return {}
      const { todo } = found
      if (toProjectId === null) {
        const rest = withoutTodo(s, todoId)
        return { ...rest, inbox: [...rest.inbox, { ...todo, stage: '' }] }
      }
      const to = s.projects.find((p) => p.id === toProjectId)
      if (!to) return {}
      const moved: Todo = to.stages.some((st) => st.id === todo.stage)
        ? todo
        : { ...todo, stage: to.stage }
      const rest = withoutTodo(s, todoId)
      return {
        ...rest,
        projects: rest.projects.map((p) =>
          p.id === to.id ? { ...p, todos: [...p.todos, moved], updatedAt: stamp() } : p,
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

  toggleTodoDone: (todoId) => {
    set((s) => mapTodo(s, todoId, (t) => withDoneAt(t, { ...t, done: !t.done })))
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

type TodoHome = Pick<ProjectsSlice, 'projects' | 'inbox'>

/** 改动一个任务：在项目里的只重建它所在的项目并更新该项目的 updatedAt，未加入项目的只重建 inbox。 */
function mapTodo(s: TodoHome, todoId: string, change: (todo: Todo) => Todo): Partial<TodoHome> {
  const apply = (todos: Todo[]) => todos.map((t) => (t.id === todoId ? change(t) : t))
  if (s.inbox.some((t) => t.id === todoId)) return { inbox: apply(s.inbox) }
  return { projects: s.projects.map((p) => (has(p, todoId) ? withTodos(p, apply(p.todos)) : p)) }
}

/** 从所在的项目或 inbox 里去掉一个任务。 */
function withoutTodo(s: TodoHome, todoId: string): TodoHome {
  const drop = (todos: Todo[]) => todos.filter((t) => t.id !== todoId)
  return {
    projects: s.projects.map((p) => (has(p, todoId) ? withTodos(p, drop(p.todos)) : p)),
    inbox: drop(s.inbox),
  }
}

function has(p: Project, todoId: string): boolean {
  return p.todos.some((t) => t.id === todoId)
}

function withTodos(p: Project, todos: Todo[]): Project {
  return { ...p, todos, updatedAt: stamp() }
}
