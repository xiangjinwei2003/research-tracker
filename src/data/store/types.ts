import type { StateCreator } from 'zustand'
import type {
  ActiveTimer,
  AnalysisRecord,
  AppState,
  FocusSession,
  NoteEntry,
  NoteSent,
  Project,
  ProjectTag,
  Todo,
} from '@/data/types'

export type UndoKind =
  | { kind: 'project-removed'; project: Project; index: number }
  | { kind: 'project-archived'; id: string; prevArchived: boolean }
  | { kind: 'todo-removed'; projectId: string; todo: Todo; index: number }
  | { kind: 'session-removed'; session: FocusSession; index: number }
  | { kind: 'note-removed'; note: NoteEntry; index: number }
  | { kind: 'replace-state'; prev: AppState }
  | { kind: 'clear-all'; prev: AppState; prevTimer: ActiveTimer | null }

/**
 * A stack entry carries a stable `token` so a specific toast can undo *its own*
 * action, not merely whatever happens to be newest on the stack. (Two deletes
 * within the toast window used to make an older toast's 撤销 revert the newer
 * action.)
 */
export type UndoEntry = UndoKind & { token: string; label: string }

/** 项目与任务 */
export interface ProjectsSlice {
  projects: Project[]
  addProject: (p: Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'archived'>) => string
  updateProject: (id: string, patch: Partial<Omit<Project, 'id' | 'createdAt'>>) => void
  /** Returns the undo token, or '' if nothing was removed. */
  removeProject: (id: string) => string
  /** Returns the undo token, or '' if the archived flag was unchanged. */
  archiveProject: (id: string, archived: boolean) => string
  /**
   * 按 `ids` 重排这些项目，只在它们原先占据的位置之间调换，
   * 不在 `ids` 里的项目（如已归档项目）位置不变。
   */
  reorderProjects: (ids: string[]) => void
  toggleProjectTag: (id: string, tag: ProjectTag) => void
  addTodo: (projectId: string, t?: Partial<Todo>) => string
  updateTodo: (projectId: string, todoId: string, patch: Partial<Todo>) => void
  /** Returns the undo token, or '' if nothing was removed. */
  removeTodo: (projectId: string, todoId: string) => string
  /** 把任务移到另一个项目，排在末尾；阶段在目标项目里不存在时改用目标项目的当前阶段。 */
  moveTodo: (fromProjectId: string, todoId: string, toProjectId: string) => void
  reorderTodos: (projectId: string, ids: string[]) => void
  toggleTodoDone: (projectId: string, todoId: string) => void
}

/** 专注计时与专注记录 */
export interface SessionsSlice {
  sessions: FocusSession[]
  /** The running countdown, or null. Persisted so a reload keeps it ticking. */
  activeTimer: ActiveTimer | null
  /**
   * Start a countdown. A timer already running is first recorded exactly like
   * `completeTimer({ early: true })` — elapsed focus is never silently dropped.
   */
  startTimer: (opts: { plannedMin: number; projectId?: string; todoId?: string }) => void
  /**
   * Record the running countdown as a session and clear it. `early` marks a
   * manual stop before 0; elapsed under 1 minute is discarded (returns null).
   */
  completeTimer: (opts?: { early?: boolean }) => FocusSession | null
  /** Discard the running countdown without recording anything. */
  cancelTimer: () => void
  /**
   * 补记一段没有经过倒计时的专注。区间由 manualSpan 算出；
   * 这里只拒绝结构上不成立的区间（抛错）。按开始时间插入，保持新的在前。
   * 有 projectId 时忽略 label。
   */
  addManualSession: (opts: {
    startedAt: number
    endedAt: number
    projectId?: string
    todoId?: string
    label?: string
    note?: string
  }) => FocusSession
  /** Returns the undo token, or '' if the session id wasn't found. */
  removeSession: (id: string) => string
}

/** 每日笔记 */
export interface NotesSlice {
  notes: NoteEntry[]
  /**
   * 新建一条笔记，插在 `afterId` 之后（没有时放在这一天的最后）。
   * 可以指定 id：今天还没有笔记时页面先用一个预留 id 渲染输入框，第一次输入时用同一个 id 建笔记，
   * 输入框不会重新挂载，输入法的组字不中断。
   */
  addNote: (opts: {
    date: string
    id?: string
    afterId?: string
    text?: string
    level?: number
    projectId?: string
    todoId?: string
  }) => string
  /** 改文字、缩进或关联。关联字段传 undefined 表示去掉。 */
  updateNote: (
    id: string,
    patch: Partial<Pick<NoteEntry, 'text' | 'level' | 'projectId' | 'todoId'>>,
  ) => void
  /** Enter：在 `at` 处把文字拆成两条，后半段成为紧随其后的同级新条目。返回新条目的 id。 */
  splitNote: (id: string, at: number) => string
  /**
   * 行首退格：并入同一天的上一条，发送记录一并并入；上一条没有关联时接过这一条的关联。
   * 返回上一条的 id 和拼接处的光标位置；没有上一条，或两条关联到不同的项目或任务时返回 null，不合并。
   */
  mergeNoteUp: (id: string) => { id: string; caret: number } | null
  /** 删除一条笔记。`undoable` 时返回撤销令牌（菜单里的删除），否则返回 ''（退格删空行）。 */
  removeNote: (id: string, opts?: { undoable?: boolean }) => string
  /** 记下一次发送到 Claude Code。 */
  markNoteSent: (id: string, sent: NoteSent) => void
  /** 发送记录配到了桌面端的 Claude Code 会话：按笔记 id 与发送时刻找到那条记录，写入会话 id。 */
  setSentSession: (noteId: string, at: number, sessionId: string) => void
}

/** 博士申请的点评 */
export interface AnalysesSlice {
  analyses: AnalysisRecord[]
  /** 保存一次分析，放在最前，只保留最近 ANALYSIS_KEEP 条。 */
  addAnalysis: (record: AnalysisRecord) => void
}

/** 撤销、整体替换与清空 */
export interface HistorySlice {
  /** 数据的 Schema 版本。 */
  version: number
  /** Last 20 reversible actions, newest first. Not persisted. */
  undoStack: UndoEntry[]
  /** Returns the undo token. */
  replaceState: (state: AppState) => string
  /** Empty projects, sessions, and the running timer. Returns the undo token. */
  clearAll: () => string
  /** Undo a specific entry by token, or the newest action when no token is given. */
  undo: (token?: string) => UndoEntry | null
}

export type Store = ProjectsSlice & SessionsSlice & NotesSlice & AnalysesSlice & HistorySlice

/** 一个分片的创建函数：拿到整个 store 的 set/get，返回这个分片的状态与操作。 */
export type SliceCreator<T> = StateCreator<Store, [['zustand/persist', unknown]], [], T>

// AppState 与 Store 的领域字段一致，这里在编译期确认。
export type StoreData = Pick<Store, keyof AppState>
