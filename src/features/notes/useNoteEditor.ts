import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { indentLevel, notesOfDay } from '@/data/notes'
import { useStore } from '@/data/store'
import type { NoteEntry } from '@/data/types'
import { takeNoteFocus, useUi } from '@/data/ui'
import { uid } from '@/lib/id'

interface FocusRequest {
  id: string
  caret: number | 'end'
}

export interface NoteRowHandlers {
  register: (id: string, el: HTMLTextAreaElement | null) => void
  onText: (entry: NoteEntry, text: string) => void
  onKey: (entry: NoteEntry, e: KeyboardEvent<HTMLTextAreaElement>) => void
}

function placeCaret(el: HTMLTextAreaElement, caret: FocusRequest['caret']): void {
  el.focus()
  const pos = caret === 'end' ? el.value.length : Math.min(caret, el.value.length)
  el.setSelectionRange(pos, pos)
}

const plain = (e: KeyboardEvent) => !e.metaKey && !e.ctrlKey && !e.altKey

/**
 * 一组日期的笔记编辑。今天没有笔记时显示一行预留的输入框，它的 id 在第一次输入时成为新笔记的 id，
 * 所以输入框不会重新挂载。Enter 拆分，Shift+Enter 换行，Tab 与 Shift+Tab 改缩进，
 * 行首退格删除空行或并入上一条，上下方向键在条目之间移动。
 */
export function useNoteEditor(days: string[], today: string) {
  const [seed] = useState(uid)
  const focusTick = useUi((s) => s.noteFocusTick)
  const fields = useRef(new Map<string, HTMLTextAreaElement>())
  const pending = useRef<FocusRequest | null>(null)
  const view = useRef({ days, today })
  useLayoutEffect(() => {
    view.current = { days, today }
  })

  /** 今天预留行的 id。 */
  const ghostId = useCallback((date: string) => `${seed}-${date}`, [seed])

  const focusEntry = useCallback((request: FocusRequest) => {
    const el = fields.current.get(request.id)
    if (el) placeCaret(el, request.caret)
    else pending.current = request
  }, [])

  // 新条目要等下一次渲染才有输入框；每次渲染后检查一次待聚焦的条目。
  useLayoutEffect(() => {
    const request = pending.current
    const el = request && fields.current.get(request.id)
    if (!el) return
    pending.current = null
    placeCaret(el, request.caret)
  })

  // 「记一条笔记」：今天最后一条有内容时新建一条空行，否则把光标放到最后一条。
  useEffect(() => {
    const { days: shown, today: now } = view.current
    if (!shown.includes(now) || !takeNoteFocus()) return
    const { notes, addNote } = useStore.getState()
    const last = notesOfDay(notes, now).at(-1)
    const id = !last ? ghostId(now) : last.text.trim() ? addNote({ date: now }) : last.id
    focusEntry({ id, caret: 'end' })
  }, [focusTick, ghostId, focusEntry])

  const handlers = useMemo<NoteRowHandlers>(() => {
    /** 当前显示的全部条目（含预留行）的 id，按屏幕上的先后。 */
    const visibleIds = () => {
      const { notes } = useStore.getState()
      return view.current.days.flatMap((date) => {
        const entries = notesOfDay(notes, date)
        if (entries.length) return entries.map((n) => n.id)
        return date === view.current.today ? [ghostId(date)] : []
      })
    }
    const move = (from: string, step: -1 | 1): boolean => {
      const ids = visibleIds()
      const id = ids[ids.indexOf(from) + step]
      if (id) focusEntry({ id, caret: step < 0 ? 'end' : 0 })
      return !!id
    }

    const split = (note: NoteEntry, el: HTMLTextAreaElement) => {
      const { updateNote, splitNote } = useStore.getState()
      const { selectionStart: start, selectionEnd: end, value } = el
      if (value === '' && note.level > 0) return updateNote(note.id, { level: note.level - 1 })
      if (start !== end) updateNote(note.id, { text: value.slice(0, start) + value.slice(end) })
      const id = splitNote(note.id, start)
      if (id) focusEntry({ id, caret: 0 })
    }

    const indent = (note: NoteEntry, outward: boolean) => {
      const { notes, updateNote } = useStore.getState()
      if (outward) {
        if (note.level > 0) updateNote(note.id, { level: note.level - 1 })
        return
      }
      const day = notesOfDay(notes, note.date)
      const above = day[day.findIndex((n) => n.id === note.id) - 1]
      updateNote(note.id, { level: indentLevel(note.level, above?.level ?? null) })
    }

    /** 行首退格。处理了返回 true，否则由输入框自己处理。 */
    const eraseBack = (note: NoteEntry, value: string): boolean => {
      const { updateNote, removeNote, mergeNoteUp } = useStore.getState()
      if (value === '') {
        // 空行还带着关联或发送记录时不删，用菜单里的删除（可以撤销）。
        if (note.projectId || note.sent?.length) return true
        if (!move(note.id, -1)) move(note.id, 1)
        removeNote(note.id)
        return true
      }
      if (note.level > 0) {
        updateNote(note.id, { level: note.level - 1 })
        return true
      }
      const merged = mergeNoteUp(note.id)
      if (merged) focusEntry(merged)
      return !!merged
    }

    return {
      register: (id, el) => {
        if (el) fields.current.set(id, el)
        else fields.current.delete(id)
      },

      onText: (entry, text) => {
        const { notes, addNote, updateNote } = useStore.getState()
        if (notes.some((n) => n.id === entry.id)) updateNote(entry.id, { text })
        else if (text !== '') addNote({ id: entry.id, date: entry.date, text })
      },

      onKey: (entry, e) => {
        // 输入法组字期间的按键（Esc 取消候选、Enter、Tab、退格）交给输入法。
        if (e.nativeEvent.isComposing || e.keyCode === 229) return
        const el = e.currentTarget
        const { selectionStart: start, selectionEnd: end, value } = el
        // 预留行还不是笔记，只响应 Esc 与方向键。
        const note = useStore.getState().notes.find((n) => n.id === entry.id)

        switch (e.key) {
          case 'Escape':
            el.blur()
            return
          case 'Enter':
            if (e.shiftKey || e.altKey) return
            e.preventDefault()
            if (!note) return
            if (plain(e)) split(note, el)
            else if (note.text.trim()) useUi.getState().open({ kind: 'compose', noteId: note.id })
            return
          case 'Tab':
            if (!plain(e)) return
            e.preventDefault()
            if (note) indent(note, e.shiftKey)
            return
          case 'Backspace':
            if (note && start === 0 && end === 0 && plain(e) && eraseBack(note, value))
              e.preventDefault()
            return
          case 'ArrowUp':
          case 'ArrowDown': {
            if (e.shiftKey || !plain(e) || start !== end) return
            const up = e.key === 'ArrowUp'
            // 只在第一行按上、最后一行按下时跨到相邻条目。
            const inside = up ? value.slice(0, start) : value.slice(end)
            if (!inside.includes('\n') && move(entry.id, up ? -1 : 1)) e.preventDefault()
          }
        }
      },
    }
  }, [ghostId, focusEntry])

  return { handlers, ghostId }
}
