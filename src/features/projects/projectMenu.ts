import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useStore } from '@/data/store'
import { PROJECT_TAG_ORDER } from '@/data/types'
import { toastUndo } from '@/features/undo/undo'
import { t } from '@/i18n'
import type { MenuGroups } from '@/ui'

const find = (id: string) => useStore.getState().projects.find((p) => p.id === id)

/** 归档或取消归档，通知里可以撤销。 */
export function toggleArchived(id: string): void {
  const project = find(id)
  if (!project) return
  const title = project.title || t('ui.untitled')
  const token = useStore.getState().archiveProject(id, !project.archived)
  toastUndo(t(project.archived ? 'project.unarchived' : 'project.archived', { title }), token)
}

function remove(id: string): void {
  const title = find(id)?.title || t('ui.untitled')
  toastUndo(t('project.deleted', { title }), useStore.getState().removeProject(id))
}

/** 在未归档的项目里上移或下移一位。 */
function move(id: string, step: -1 | 1): void {
  const { projects, reorderProjects } = useStore.getState()
  const ids = projects.filter((p) => !p.archived).map((p) => p.id)
  const from = ids.indexOf(id)
  const [item] = ids.splice(from, 1)
  ids.splice(from + step, 0, item)
  reorderProjects(ids)
}

/** 项目的菜单：列表里右键、项目详情的更多共用。 */
export function projectMenu(id: string, { onAdd }: { onAdd?: () => void } = {}): MenuGroups {
  const project = find(id)
  if (!project) return []
  const active = useStore.getState().projects.filter((p) => !p.archived)
  const index = active.indexOf(project)
  return [
    onAdd && { items: [{ label: t('task.add'), icon: Plus, onSelect: onAdd }] },
    onAdd && {
      heading: t('project.tags'),
      items: PROJECT_TAG_ORDER.map((tag) => ({
        label: t(`project.tag.${tag}`),
        checked: project.tags?.includes(tag) ?? false,
        onSelect: () => useStore.getState().toggleProjectTag(id, tag),
      })),
    },
    {
      items: [
        index > 0 && { label: t('ui.moveUp'), icon: ArrowUp, onSelect: () => move(id, -1) },
        index >= 0 &&
          index < active.length - 1 && {
            label: t('ui.moveDown'),
            icon: ArrowDown,
            onSelect: () => move(id, 1),
          },
      ],
    },
    {
      items: [
        {
          label: t(project.archived ? 'project.unarchive' : 'project.archive'),
          icon: project.archived ? ArchiveRestore : Archive,
          onSelect: () => toggleArchived(id),
        },
        { label: t('ui.delete'), icon: Trash2, danger: true, onSelect: () => remove(id) },
      ],
    },
  ]
}
