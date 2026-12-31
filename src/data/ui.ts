import { create } from 'zustand'
import { createFlag } from '@/lib/preference'
import type { Priority } from './types'

/** 分区。顺序见 app/tabs.ts。 */
export type Tab = 'dashboard' | 'notes' | 'timeline' | 'review' | 'phd' | 'archived'

/** 对话框。同一时间只有一个，内容由 app/Dialogs.tsx 按 kind 载入。 */
export type Dialog =
  | { kind: 'project'; id: string }
  | { kind: 'todo'; id: string }
  /** projectId：不传时用上次选的项目，null 为不加入项目。 */
  | { kind: 'new-todo'; projectId?: string | null; group?: Priority | 'pending'; date?: string }
  | { kind: 'prompt'; todoId: string }
  /** 把一条笔记转成提示词。 */
  | { kind: 'compose'; noteId: string }
  /** 把一条笔记关联到项目或任务。 */
  | { kind: 'link'; noteId: string }
  | { kind: 'capture' }
  /** 补记一段专注，date 是默认的日期。 */
  | { kind: 'log'; date: string }
  | { kind: 'subscribe' }
  | { kind: 'settings' }
  | { kind: 'goal' }

/** 右侧固定笔记栏是否打开：本机界面偏好，不进数据文件。 */
const notesPinned = createFlag('research-tracker.notes-pinned', false)

/** 「记一条笔记」的焦点请求：笔记列表可能在请求之后才挂载，挂载时取走。 */
let noteFocusPending = false

interface UiState {
  tab: Tab
  dialog: Dialog | null
  /** 关闭当前对话框后回到的对话框，例如从项目详情打开的任务。 */
  back: Dialog | null
  notesPinned: boolean
  /** 「记一条笔记」请求的序号，每次请求加一；笔记列表收到新的序号时把光标放到今天最后一条末尾。 */
  noteFocusTick: number
  goTo: (tab: Tab) => void
  /** 打开对话框，替换正在显示的。`stacked` 时关闭后回到正在显示的那一个。 */
  open: (dialog: Dialog, opts?: { stacked?: boolean }) => void
  /** 对话框播完离开动画后调用。`from` 是要关闭的那一个，期间已经换成别的对话框时不处理。 */
  close: (from: Dialog) => void
  toggleNotesPinned: () => void
  requestNoteFocus: () => void
}

/**
 * 界面状态：当前分区、对话框、笔记栏、笔记焦点。不持久化（笔记栏除外）。
 * 任何组件都可以直接调用这里的操作，不需要把回调一层层传下去。
 */
export const useUi = create<UiState>()((set, get) => ({
  tab: 'dashboard',
  dialog: null,
  back: null,
  notesPinned: notesPinned.get(),
  noteFocusTick: 0,
  goTo: (tab) => set({ tab }),
  open: (dialog, { stacked = false } = {}) =>
    set((s) => ({ dialog, back: stacked ? s.dialog : null })),
  close: (from) => set((s) => (s.dialog === from ? { dialog: s.back, back: null } : s)),
  toggleNotesPinned: () => {
    const next = !get().notesPinned
    notesPinned.set(next)
    set({ notesPinned: next })
  },
  requestNoteFocus: () => {
    noteFocusPending = true
    set((s) => ({ noteFocusTick: s.noteFocusTick + 1 }))
  },
}))

/** 打开任务详情。已经在另一个对话框里时，关闭后回到那里。 */
export const openTodo = (id: string): void =>
  useUi.getState().open({ kind: 'todo', id }, { stacked: true })

export const openProject = (id: string): void => useUi.getState().open({ kind: 'project', id })

/** 取走「记一条笔记」的焦点请求，有请求时返回 true。 */
export function takeNoteFocus(): boolean {
  const had = noteFocusPending
  noteFocusPending = false
  return had
}
