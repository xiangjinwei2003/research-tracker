import { useMemo } from 'react'
import { useStore } from '@/data/store'
import { t } from '@/i18n'
import { Dot, Modal, SearchList, type SearchItem } from '@/ui'

/** 把一条笔记关联到项目，或项目里一项未完成的任务。 */
export default function LinkDialog({ noteId, onClose }: { noteId: string; onClose: () => void }) {
  const projects = useStore((s) => s.projects)
  const note = useStore((s) => s.notes.find((n) => n.id === noteId))
  const current = note?.projectId ? key(note.projectId, note.todoId) : ''
  const groups = useMemo<SearchItem[][]>(
    () =>
      projects
        .filter((p) => !p.archived)
        .map((p) => [
          {
            value: key(p.id),
            label: p.title || t('ui.untitled'),
            mark: <Dot color={p.color} />,
            checked: current === key(p.id),
          },
          ...p.todos
            .filter((x) => !x.done)
            .map((x) => ({
              value: key(p.id, x.id),
              label: x.title || t('ui.untitled'),
              checked: current === key(p.id, x.id),
              parent: p.title || t('ui.untitled'),
            })),
        ]),
    [projects, current],
  )
  return (
    <Modal title={t('note.link')} onClose={onClose}>
      {(close) => (
        <SearchList
          label={t('note.search')}
          empty={t('note.noMatch')}
          groups={groups}
          onSelect={(value) => {
            const [projectId, todoId] = value.split('/')
            useStore.getState().updateNote(noteId, { projectId, todoId })
            close()
          }}
        />
      )}
    </Modal>
  )
}

const key = (projectId: string, todoId?: string) => (todoId ? `${projectId}/${todoId}` : projectId)
