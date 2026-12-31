import { NOTE_MAX_LEVEL, type NoteEntry } from '@/data/types'
import { uid } from '@/lib/id'
import { insertionIndex, notesOfDay } from '@/data/notes'
import { changes, insertAt, makeUndo, pushUndo, stamp } from './helpers'
import type { NotesSlice, SliceCreator } from './types'

export const createNotesSlice: SliceCreator<NotesSlice> = (set, get) => ({
  notes: [],

  addNote: ({ date, id: wanted, afterId, text, level, projectId, todoId }) => {
    const id = wanted && !get().notes.some((n) => n.id === wanted) ? wanted : uid()
    const now = stamp()
    const note: NoteEntry = {
      id,
      date,
      text: text ?? '',
      level: clampNoteLevel(level ?? 0),
      createdAt: now,
      updatedAt: now,
    }
    if (projectId) {
      note.projectId = projectId
      if (todoId) note.todoId = todoId
    }
    set((s) => ({ notes: insertAt(s.notes, insertionIndex(s.notes, date, afterId), note) }))
    return id
  },

  updateNote: (id, patch) => {
    const current = get().notes.find((n) => n.id === id)
    if (!current || !changes(current, patch)) return
    set((s) => ({
      notes: s.notes.map((n) => {
        if (n.id !== id) return n
        const next: NoteEntry = { ...n, updatedAt: stamp() }
        if (patch.text !== undefined) next.text = patch.text
        if (patch.level !== undefined) next.level = clampNoteLevel(patch.level)
        if ('projectId' in patch) {
          if (patch.projectId) next.projectId = patch.projectId
          else delete next.projectId
          // 换了项目或去掉项目时，原来的任务关联不再成立。
          if (!patch.projectId || patch.projectId !== n.projectId) delete next.todoId
        }
        if ('todoId' in patch) {
          if (patch.todoId && next.projectId) next.todoId = patch.todoId
          else delete next.todoId
        }
        return next
      }),
    }))
  },

  splitNote: (id, at) => {
    const note = get().notes.find((n) => n.id === id)
    if (!note) return ''
    const head = note.text.slice(0, at)
    const tail = note.text.slice(at)
    get().updateNote(id, { text: head })
    return get().addNote({ date: note.date, afterId: id, text: tail, level: note.level })
  },

  mergeNoteUp: (id) => {
    const note = get().notes.find((n) => n.id === id)
    if (!note) return null
    const day = notesOfDay(get().notes, note.date)
    const at = day.findIndex((n) => n.id === id)
    if (at <= 0) return null
    const prev = day[at - 1]
    const conflict =
      !!note.projectId &&
      !!prev.projectId &&
      (note.projectId !== prev.projectId || (note.todoId ?? '') !== (prev.todoId ?? ''))
    if (conflict) return null
    const caret = prev.text.length
    const merged: NoteEntry = { ...prev, text: prev.text + note.text, updatedAt: stamp() }
    if (!prev.projectId && note.projectId) {
      merged.projectId = note.projectId
      if (note.todoId) merged.todoId = note.todoId
    }
    const sent = [...(prev.sent ?? []), ...(note.sent ?? [])].sort((a, b) => a.at - b.at)
    if (sent.length) merged.sent = sent
    set((s) => ({
      notes: s.notes.filter((n) => n.id !== id).map((n) => (n.id === prev.id ? merged : n)),
    }))
    return { id: prev.id, caret }
  },

  removeNote: (id, opts) => {
    const index = get().notes.findIndex((n) => n.id === id)
    if (index === -1) return ''
    const note = get().notes[index]
    if (!opts?.undoable) {
      set((s) => ({ notes: s.notes.filter((n) => n.id !== id) }))
      return ''
    }
    const entry = makeUndo({ kind: 'note-removed', note, index })
    set((s) => ({ notes: s.notes.filter((n) => n.id !== id), undoStack: pushUndo(s, entry) }))
    return entry.token
  },

  markNoteSent: (id, { at = Date.now(), ...sent }) => {
    set((s) => ({
      notes: s.notes.map((n) =>
        n.id === id ? { ...n, sent: [...(n.sent ?? []), { at, ...sent }], updatedAt: stamp() } : n,
      ),
    }))
  },

  setSentSession: (noteId, at, sessionId) => {
    set((s) => ({
      notes: s.notes.map((n) =>
        n.id === noteId && n.sent?.some((x) => x.at === at)
          ? { ...n, sent: n.sent.map((x) => (x.at === at ? { ...x, sessionId } : x)) }
          : n,
      ),
    }))
  },
})

function clampNoteLevel(level: number): number {
  return Math.min(NOTE_MAX_LEVEL, Math.max(0, Math.trunc(level)))
}
