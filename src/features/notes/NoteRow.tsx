import { memo, useCallback, type CSSProperties } from 'react'
import { Ellipsis } from 'lucide-react'
import { useStore } from '@/data/store'
import type { NoteEntry } from '@/data/types'
import { openProject, openTodo } from '@/data/ui'
import { t } from '@/i18n'
import { Dot, MenuButton, openContextMenu, Textarea } from '@/ui'
import { noteMenu } from './noteMenu'
import { SentLine } from './SentLine'
import type { NoteRowHandlers } from './useNoteEditor'

interface Props {
  entry: NoteEntry
  /** 今天还没有笔记时预留的输入行，第一次输入才建笔记。 */
  ghost: boolean
  handlers: NoteRowHandlers
}

/** 一条笔记：文字、关联的任务、发送记录。 */
export const NoteRow = memo(function NoteRow({ entry, ghost, handlers }: Props) {
  const { register } = handlers
  const ref = useCallback(
    (el: HTMLTextAreaElement | null) => register(entry.id, el),
    [register, entry.id],
  )
  return (
    <li
      className="note-row reveal-scope"
      style={{ '--level': entry.level } as CSSProperties}
      onContextMenu={ghost ? undefined : (e) => openContextMenu(e, noteMenu(entry.id))}
    >
      <div className="min-w-0 flex-1">
        <Textarea
          bare
          rows={1}
          ref={ref}
          value={entry.text}
          placeholder={ghost ? t('note.placeholder') : undefined}
          aria-label={t('note.text')}
          onChange={(e) => handlers.onText(entry, e.target.value)}
          onKeyDown={(e) => handlers.onKey(entry, e)}
        />
        {entry.projectId ? <LinkLine projectId={entry.projectId} todoId={entry.todoId} /> : null}
        {entry.sent?.length ? <SentLine sent={entry.sent} /> : null}
      </div>
      {ghost ? null : (
        <MenuButton
          label={t('ui.more')}
          className="btn btn-icon reveal"
          items={() => noteMenu(entry.id)}
        >
          <Ellipsis aria-hidden />
        </MenuButton>
      )}
    </li>
  )
})

/** 关联的项目或任务，点一下打开。 */
function LinkLine({ projectId, todoId }: { projectId: string; todoId?: string }) {
  const project = useStore((s) => s.projects.find((p) => p.id === projectId))
  const todo = todoId ? project?.todos.find((x) => x.id === todoId) : undefined
  if (!project || (todoId && !todo)) return <span className="note-meta">{t('note.missing')}</span>
  return (
    <button
      type="button"
      className="note-meta touch-target hover:text-foreground"
      onClick={() => (todo ? openTodo(todo.id) : openProject(project.id))}
    >
      <Dot color={project.color} />
      <span className="truncate">{(todo ?? project).title || t('ui.untitled')}</span>
    </button>
  )
}
