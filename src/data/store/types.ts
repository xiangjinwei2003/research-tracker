import type { StateCreator } from 'zustand'
import type {
  ActiveTimer,
  MentorReview,
  MentorTurn,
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
  | { kind: 'todo-removed'; projectId: string | null; todo: Todo; index: number }
  | { kind: 'session-removed'; session: FocusSession; index: number }
  | { kind: 'note-removed'; note: NoteEntry; index: number }
  | { kind: 'replace-state'; prev: AppState }
  | { kind: 'clear-all'; prev: AppState; prevTimer: ActiveTimer | null }

/** 栈中的每个条目带有稳定的 `token`，使某个提示可以撤销它自己对应的操作，而不是栈中碰巧最新的操作。（此前在提示显示期间连续删除两次，较早的提示的撤销会还原较新的操作。） */
export type UndoEntry = UndoKind & { token: string; label: string }

/** 项目与任务 */
export interface ProjectsSlice {
  projects: Project[]
  /** 未加入项目的任务。 */
  inbox: Todo[]
  addProject: (p: Omit<Project, 'id' | 'createdAt' | 'updatedAt' | 'archived'>) => string
  updateProject: (id: string, patch: Partial<Omit<Project, 'id' | 'createdAt'>>) => void
  /** 返回撤销 token；没有删除任何内容时返回 ''。 */
  removeProject: (id: string) => string
  /** 返回撤销 token；归档标记未变化时返回 ''。 */
  archiveProject: (id: string, archived: boolean) => string
  /**
   * 按 `ids` 重排这些项目，只在它们原先占据的位置之间调换，
   * 不在 `ids` 里的项目（如已归档项目）位置不变。
   */
  reorderProjects: (ids: string[]) => void
  toggleProjectTag: (id: string, tag: ProjectTag) => void
  /** projectId 为 null 时加到未加入项目的任务里。 */
  addTodo: (projectId: string | null, t?: Partial<Todo>) => string
  updateTodo: (todoId: string, patch: Partial<Todo>) => void
  /** 返回撤销 token；没有删除任何内容时返回 ''。 */
  removeTodo: (todoId: string) => string
  /** 把任务移到另一个项目，排在末尾；阶段在目标项目里不存在时改用目标项目的当前阶段。 */
  moveTodo: (todoId: string, toProjectId: string | null) => void
  reorderTodos: (projectId: string, ids: string[]) => void
  toggleTodoDone: (todoId: string) => void
}

/** 专注计时与专注记录 */
export interface SessionsSlice {
  sessions: FocusSession[]
  /** 正在运行的倒计时，没有时为 null。持久化保存，重新加载后继续计时。 */
  activeTimer: ActiveTimer | null
  /** 开始倒计时。已有正在运行的计时器时，先按 `completeTimer({ early: true })` 的方式记录，已经专注的时长不会被丢弃。 */
  startTimer: (opts: { plannedMin: number; projectId?: string; todoId?: string }) => void
  /** 把正在运行的倒计时记录为一次专注并清除。`early` 表示在倒计时归零前手动停止；不足 1 分钟的时长被丢弃（返回 null）。 */
  completeTimer: (opts?: { early?: boolean }) => FocusSession | null
  /** 丢弃正在运行的倒计时，不记录任何内容。 */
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
  /** 返回撤销 token；找不到该专注记录的 id 时返回 ''。 */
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

/** 博士申请的评估 */
export interface ReviewsSlice {
  reviews: MentorReview[]
  /** 保存一次评估，放在最前，只保留最近 REVIEW_KEEP 条。 */
  addReview: (review: MentorReview) => void
  /** 在一条评估的对话末尾加一条。找不到这条评估时不改动。 */
  appendReviewTurn: (reviewId: string, turn: MentorTurn) => void
}

/** 撤销、整体替换与清空 */
export interface HistorySlice {
  /** 数据的 Schema 版本。 */
  version: number
  /** 最近 20 个可撤销的操作，最新的在前。不持久化。 */
  undoStack: UndoEntry[]
  /** 返回撤销 token。 */
  replaceState: (state: AppState) => string
  /** 清空项目、专注记录和正在运行的计时器。返回撤销 token。 */
  clearAll: () => string
  /** 按 token 撤销指定条目；未提供 token 时撤销最新的操作。 */
  undo: (token?: string) => UndoEntry | null
}

export type Store = ProjectsSlice & SessionsSlice & NotesSlice & ReviewsSlice & HistorySlice

/** 一个分片的创建函数：拿到整个 store 的 set/get，返回这个分片的状态与操作。 */
export type SliceCreator<T> = StateCreator<Store, [['zustand/persist', unknown]], [], T>

// AppState 与 Store 的领域字段一致，这里在编译期确认。
export type StoreData = Pick<Store, keyof AppState>
