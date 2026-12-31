import { Link2, Link2Off, SendHorizontal, Trash2 } from 'lucide-react'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { toastUndo } from '@/features/undo/undo'
import { t } from '@/i18n'
import type { MenuGroups } from '@/ui'

/** 一条笔记的菜单：更多按钮与右键共用。 */
export function noteMenu(noteId: string): MenuGroups {
  const note = useStore.getState().notes.find((n) => n.id === noteId)
  if (!note) return []
  const { open } = useUi.getState()
  const { updateNote, removeNote } = useStore.getState()
  return [
    {
      items: [
        !!note.text.trim() && {
          label: t('note.compose'),
          icon: SendHorizontal,
          shortcut: '⌘↩',
          onSelect: () => open({ kind: 'compose', noteId }),
        },
        {
          label: t('note.link'),
          icon: Link2,
          onSelect: () => open({ kind: 'link', noteId }),
        },
        !!note.projectId && {
          label: t('note.unlink'),
          icon: Link2Off,
          onSelect: () => updateNote(noteId, { projectId: undefined, todoId: undefined }),
        },
      ],
    },
    {
      items: [
        {
          label: t('ui.delete'),
          icon: Trash2,
          danger: true,
          onSelect: () => toastUndo(t('note.deleted'), removeNote(noteId, { undoable: true })),
        },
      ],
    },
  ]
}
