import { useUi } from '@/data/ui'
import { undoLast } from '@/features/undo/undo'
import { isBareShortcut, overlayIsOpen } from '@/lib/keyboard'
import { sizeClass } from '@/lib/viewport'
import { QUICK_NOTE_EVENT } from '@/platform/quickNote'
import { TAB_ORDER } from './tabs'

/** 记一条笔记：右侧笔记栏可见时在栏里，否则打开笔记页。M、全局快捷键和菜单栏菜单都走这里。 */
function quickNote(): void {
  const { notesPinned, tab, goTo, requestNoteFocus } = useUi.getState()
  const paneVisible = notesPinned && tab !== 'notes' && sizeClass() === 'expanded'
  if (!paneVisible) goTo('notes')
  requestNoteFocus()
}

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.matches('input, textarea, [contenteditable]')
}

function onKey(e: KeyboardEvent): void {
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
    // 输入框里的撤销交给输入框自己。
    if (!isTextField(e.target) && undoLast()) e.preventDefault()
    return
  }
  if (!isBareShortcut(e, overlayIsOpen(document))) return
  if (e.key.toLowerCase() === 'm') {
    e.preventDefault()
    quickNote()
    return
  }
  const tab = TAB_ORDER[Number(e.key) - 1]
  if (!tab) return
  e.preventDefault()
  useUi.getState().goTo(tab)
}

/** 全局快捷键：⌘Z 撤销上一个删除类操作，数字键按导航顺序切换分区，M 记一条笔记。 */
export function startShortcuts(): () => void {
  window.addEventListener('keydown', onKey)
  window.addEventListener(QUICK_NOTE_EVENT, quickNote)
  return () => {
    window.removeEventListener('keydown', onKey)
    window.removeEventListener(QUICK_NOTE_EVENT, quickNote)
  }
}
