import { create } from 'zustand'

/** 侧栏里的分区。顺序见 app/tabs.ts。 */
export type Tab = 'dashboard' | 'notes' | 'timeline' | 'review' | 'phd' | 'archived'

/** 右侧固定笔记栏是否打开：本机界面偏好，不进数据文件。 */
const PIN_KEY = 'research-tracker.notes-pinned'

function readPinned(): boolean {
  try {
    return localStorage.getItem(PIN_KEY) === '1'
  } catch {
    // 读不到 localStorage（隐私模式等）时按未固定处理，只影响这一项界面偏好。
    return false
  }
}

function writePinned(pinned: boolean): void {
  try {
    localStorage.setItem(PIN_KEY, pinned ? '1' : '0')
  } catch {
    // 写不进去只影响下次打开时的默认状态。
  }
}

/** 「记一条笔记」的焦点请求：笔记列表可能在请求之后才挂载，挂载时取走。 */
let noteFocusPending = false

interface UiState {
  tab: Tab
  /** 正在编辑的项目（项目详情弹窗），没有为 null。 */
  editingProjectId: string | null
  /** 正在编辑的任务（任务弹窗），没有为 null。新建任务的弹窗由发起的页面自己管理。 */
  editingTodoId: string | null
  notesPinned: boolean
  /** 「记一条笔记」请求的序号，每次请求加一；笔记列表收到新的序号时把光标放到今天最后一条末尾。 */
  noteFocusTick: number
  goTo: (tab: Tab) => void
  openProject: (id: string) => void
  closeProject: () => void
  openTodo: (todoId: string) => void
  closeTodo: () => void
  toggleNotesPinned: () => void
  requestNoteFocus: () => void
}

/**
 * 界面状态：当前分区、打开的项目详情与任务详情、笔记栏、笔记焦点。不持久化（笔记栏除外，见 PIN_KEY）。
 * 任何组件都可以直接调用这里的操作，不需要把回调一层层传下去。
 */
export const useUi = create<UiState>()((set, get) => ({
  tab: 'dashboard',
  editingProjectId: null,
  editingTodoId: null,
  notesPinned: readPinned(),
  noteFocusTick: 0,
  goTo: (tab) => set({ tab }),
  openProject: (id) => set({ editingProjectId: id }),
  closeProject: () => set({ editingProjectId: null }),
  openTodo: (todoId) => set({ editingTodoId: todoId }),
  closeTodo: () => set({ editingTodoId: null }),
  toggleNotesPinned: () => {
    const next = !get().notesPinned
    writePinned(next)
    set({ notesPinned: next })
  },
  requestNoteFocus: () => {
    noteFocusPending = true
    set((s) => ({ noteFocusTick: s.noteFocusTick + 1 }))
  },
}))

/** 取走「记一条笔记」的焦点请求，有请求时返回 true。 */
export function takeNoteFocus(): boolean {
  const had = noteFocusPending
  noteFocusPending = false
  return had
}
