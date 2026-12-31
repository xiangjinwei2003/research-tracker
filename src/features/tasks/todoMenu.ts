import { createElement } from 'react'
import { CalendarDays, FolderOpen, Sparkles, Timer, Trash2 } from 'lucide-react'
import { findTodo } from '@/data/selectors'
import { useStore } from '@/data/store'
import { PRIORITY_ORDER } from '@/data/types'
import { openProject, useUi } from '@/data/ui'
import { t } from '@/i18n'
import { duration } from '@/i18n/format'
import { FOCUS_MINUTES, startFocus } from '@/platform/focusSession'
import { IN_ARTIFACT } from '@/platform/runtime'
import { getSample } from '@/platform/sample'
import { pickDate, type MenuGroups } from '@/ui'
import { GroupDot } from './GroupDot'
import { boardGroup } from './taskBoard'
import { deleteTodo } from './todoActions'

interface Options {
  /** 月历对齐的元素。不传时菜单里没有日期与优先级（任务详情里已有）。 */
  anchor?: HTMLElement
}

/** 任务的菜单：右键、更多按钮与任务详情共用。 */
export function todoMenu(todoId: string, { anchor }: Options = {}): MenuGroups {
  const found = findTodo(useStore.getState(), todoId)
  if (!found) return []
  const { project, todo } = found
  const { updateTodo } = useStore.getState()
  return [
    {
      items: [
        ...FOCUS_MINUTES.map((minutes) => ({
          label: t('task.focus', { time: duration(minutes) }),
          icon: Timer,
          onSelect: () => startFocus(minutes, todoId),
        })),
        IN_ARTIFACT && {
          label: t('task.prompt'),
          icon: Sparkles,
          disabled: getSample() === null,
          onSelect: () => useUi.getState().open({ kind: 'prompt', todoId }),
        },
      ],
    },
    {
      items: [
        project && {
          label: t('task.openProject'),
          icon: FolderOpen,
          onSelect: () => openProject(project.id),
        },
        anchor && {
          label: t('task.due'),
          icon: CalendarDays,
          onSelect: async () => {
            const picked = await pickDate({
              anchor,
              value: todo.endDate,
              clearable: true,
              align: 'end',
            })
            if (picked !== null) updateTodo(todoId, { endDate: picked })
          },
        },
      ],
    },
    anchor && {
      heading: t('task.priority'),
      items: PRIORITY_ORDER.map((priority) => ({
        label: t(`task.level.${priority}`),
        mark: createElement(GroupDot, { group: priority }),
        checked: boardGroup(todo) === priority,
        onSelect: () => updateTodo(todoId, { priority }),
      })),
    },
    {
      items: [
        {
          label: t('ui.delete'),
          icon: Trash2,
          danger: true,
          onSelect: () => deleteTodo(todoId),
        },
      ],
    },
  ]
}
