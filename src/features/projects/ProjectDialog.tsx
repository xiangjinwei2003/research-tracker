import { useEffect, useMemo } from 'react'
import { DotsThree } from '@/ui/icons'
import { useToday } from '@/data/clock'
import { useStore } from '@/data/store'
import { PROJECT_TAG_ORDER, type Todo } from '@/data/types'
import { QuickAddTodo } from '@/features/tasks/QuickAddTodo'
import { TaskList } from '@/features/tasks/TaskList'
import { t } from '@/i18n'
import { Flip, Input, MenuButton, Modal, Section, Textarea } from '@/ui'
import { FolderField } from './FolderField'
import { ProjectColorPicker } from './ProjectColorPicker'
import { projectMenu } from './projectMenu'
import { TagToggle } from './ProjectTags'

const asItems = (todos: Todo[]) => todos.map((todo) => ({ todo }))

/** 项目详情：改动即时保存，没有保存按钮。 */
export default function ProjectDialog({
  projectId,
  onClose,
}: {
  projectId: string
  onClose: () => void
}) {
  const project = useStore((s) => s.projects.find((p) => p.id === projectId))
  const { updateProject, toggleProjectTag, reorderTodos } = useStore.getState()
  const today = useToday()
  const todos = project?.todos
  const [open, done] = useMemo(
    () => [todos?.filter((x) => !x.done) ?? [], todos?.filter((x) => x.done) ?? []],
    [todos],
  )
  const missing = !project
  useEffect(() => {
    if (missing) onClose()
  }, [missing, onClose])
  if (!project) return null

  return (
    <Modal
      size="lg"
      title={t('project.detail')}
      onClose={onClose}
      actions={
        <MenuButton label={t('ui.more')} items={() => projectMenu(projectId)}>
          <DotsThree aria-hidden />
        </MenuButton>
      }
    >
      <Flip className="grid gap-5">
        <div className="flex gap-2">
          <ProjectColorPicker
            value={project.color}
            onChange={(color) => updateProject(projectId, { color })}
          />
          <Input
            aria-label={t('project.name')}
            placeholder={t('project.name')}
            value={project.title}
            onChange={(e) => updateProject(projectId, { title: e.target.value })}
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('project.tags')}>
          {PROJECT_TAG_ORDER.map((tag) => (
            <TagToggle
              key={tag}
              tag={tag}
              on={project.tags?.includes(tag) ?? false}
              onToggle={() => toggleProjectTag(projectId, tag)}
            />
          ))}
        </div>
        <Section as="h3" title={t('project.tasks')} count={open.length}>
          <TaskList
            dot
            className="py-1"
            today={today}
            items={asItems(open)}
            onReorder={(ids) => reorderTodos(projectId, [...ids, ...done.map((x) => x.id)])}
          />
          <div data-flip="add">
            <QuickAddTodo projectId={projectId} />
          </div>
        </Section>
        {done.length ? (
          <Section
            as="h3"
            id="project-done"
            defaultOpen={false}
            title={t('project.done')}
            count={done.length}
            data-flip="done"
          >
            <TaskList dot className="py-1" today={today} items={asItems(done)} />
          </Section>
        ) : null}
        <div data-flip="notes" className="grid gap-5">
          <Textarea
            placeholder={t('project.notes')}
            aria-label={t('project.notes')}
            value={project.notes}
            onChange={(e) => updateProject(projectId, { notes: e.target.value })}
          />
          <FolderField
            value={project.folder ?? ''}
            onChange={(value) =>
              updateProject(projectId, { folder: value.trim() ? value : undefined })
            }
          />
        </div>
      </Flip>
    </Modal>
  )
}
