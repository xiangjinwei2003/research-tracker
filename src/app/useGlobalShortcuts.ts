import { useEffect } from 'react'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { isBareShortcut, overlayIsOpen } from '@/shared/lib/keyboard'
import { toast } from '@/shared/lib/toast'
import { QUICK_NOTE_EVENT } from '@/platform/quickNote'
import { TAB_ORDER } from './tabs'

/** 右侧笔记栏出现的窗口宽度，与 index.css 的 .notes-pane 一致。 */
const PANE_MIN_WIDTH = 1100

/**
 * 记一条笔记：右侧栏可见时在栏里，否则打开笔记页；置顶小窗里就在小窗里。
 * M、桌面版的全局快捷键和菜单栏菜单都走这里。
 */
export function quickNote(): void {
  const { notesPinned, tab, goTo, requestNoteFocus } = useUi.getState()
  const paneVisible = notesPinned && tab !== 'notes' && window.innerWidth >= PANE_MIN_WIDTH
  if (!paneVisible) goTo('notes')
  requestNoteFocus()
}

function isTextField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  const tag = el?.tagName?.toLowerCase()
  return tag === 'input' || tag === 'textarea' || !!el?.isContentEditable
}

/** 全局快捷键：⌘Z 撤销上一个删除类操作，数字键按侧栏顺序切换分区，M 记一条笔记。 */
export function useGlobalShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const isUndo = (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z'
      if (isUndo) {
        // 输入框里的撤销交给输入框自己。
        if (isTextField(e.target)) return
        const entry = useStore.getState().undo()
        if (entry) {
          e.preventDefault()
          toast({ message: `已撤销：${entry.label}` })
        }
        return
      }
      if (!isBareShortcut(e, overlayIsOpen(document))) return
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault()
        quickNote()
        return
      }
      const tab = TAB_ORDER[Number(e.key) - 1]
      if (!tab) return
      e.preventDefault()
      useUi.getState().goTo(tab)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(QUICK_NOTE_EVENT, quickNote)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(QUICK_NOTE_EVENT, quickNote)
    }
  }, [])
}
