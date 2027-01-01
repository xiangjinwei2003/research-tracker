import { useEffect } from 'react'
import { DotsThree } from '@/ui/icons'
import { findTodo } from '@/data/selectors'
import { useStore } from '@/data/store'
import { useActiveProjects } from '@/data/useActiveProjects'
import { t } from '@/i18n'
import { Input, MenuButton, Modal } from '@/ui'
import { boardGroup, groupPatch } from './taskBoard'
import { TaskFields, type TaskDraft } from './TaskFields'
import { todoMenu } from './todoMenu'

/** 任务详情：改动即时保存，没有保存按钮。 */
export default function EditTaskDialog({
  todoId,
  onClose,
}: {
  todoId: string
  onClose: () => void
}) {
  const projects = useActiveProjects()
  const found = useStore((s) => findTodo(s, todoId))
  const { updateTodo, moveTodo } = useStore.getState()
  // 任务被删除（这里的菜单、撤销新建）后关闭。
  const missing = !found
  useEffect(() => {
    if (missing) onClose()
  }, [missing, onClose])
  if (!found) return null
  const { project, todo } = found

  const change = ({ projectId, group, ...rest }: Partial<TaskDraft>) => {
    if (projectId !== undefined) moveTodo(todoId, projectId)
    if (group) updateTodo(todoId, groupPatch(group))
    if (Object.keys(rest).length) updateTodo(todoId, rest)
  }

  return (
    <Modal
      title={t('task.detail')}
      onClose={onClose}
      actions={
        <MenuButton label={t('ui.more')} items={() => todoMenu(todoId)}>
          <DotsThree aria-hidden />
        </MenuButton>
      }
    >
      <TaskFields
        title={
          <Input
            aria-label={t('task.title')}
            placeholder={t('task.title')}
            value={todo.title}
            onChange={(e) => updateTodo(todoId, { title: e.target.value })}
          />
        }
        projects={projects}
        value={{
          projectId: project?.id ?? null,
          group: boardGroup(todo),
          endDate: todo.endDate,
          notes: todo.notes ?? '',
        }}
        onChange={change}
      />
    </Modal>
  )
}
