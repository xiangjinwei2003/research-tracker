import { memo } from 'react'
import { Ellipsis } from 'lucide-react'
import type { Project, Todo } from '@/data/types'
import { openTodo } from '@/data/ui'
import { t } from '@/i18n'
import { dueText } from '@/i18n/format'
import { cn } from '@/lib/cn'
import type { DueTone } from '@/lib/date'
import { Checkbox, MenuButton, openContextMenu } from '@/ui'
import { toggleTodo, useCompleting } from './completing'
import { GroupDot } from './GroupDot'
import { boardGroup } from './taskBoard'
import { todoTitle } from './todoActions'
import { todoMenu } from './todoMenu'

const TONE: Record<DueTone, string> = {
  overdue: 'text-destructive',
  today: 'text-today',
  soon: '',
  later: '',
}

interface Props {
  todo: Todo
  /** 今天的日期，用于截止日期的写法与颜色。 */
  today: string
  /** 任务所属的项目，写在标题左侧。 */
  project?: Project | null
  /** 不写项目名时（项目自己的列表），标题前显示优先级圆点。 */
  dot?: boolean
  draggable?: boolean
  dragging?: boolean
  /** 拖动经过、松手后会被占据位置的行。 */
  dropTarget?: boolean
}

/**
 * 任务的一行：勾选框、项目、标题与备注、更多、截止日期。列宽由 TaskList 的网格统一决定。
 * 宽度不够时先省去备注，再把项目名放到标题下面；日期始终在最右。
 */
export const TaskRow = memo(function TaskRow({
  todo,
  today,
  project,
  dot = false,
  draggable = false,
  dragging = false,
  dropTarget = false,
}: Props) {
  const completing = useCompleting(todo.id)
  const done = todo.done || completing
  const title = todoTitle(todo)
  const notes = todo.notes?.trim()
  const due = todo.done ? null : dueText(todo.endDate, today)

  return (
    <li
      draggable={draggable || undefined}
      data-todo-id={todo.id}
      onContextMenu={(e) => openContextMenu(e, todoMenu(todo.id, { anchor: e.currentTarget }))}
      className={cn(
        'task-row reveal-scope',
        dragging && 'opacity-40',
        completing && 'opacity-60',
        dropTarget && 'drop-target',
      )}
    >
      <Checkbox
        checked={done}
        onChange={() => toggleTodo(todo.id)}
        label={t('task.complete', { title })}
      />
      <button type="button" className="task-open" onClick={() => openTodo(todo.id)}>
        {project ? <span className="task-project">{project.title || t('ui.untitled')}</span> : null}
        <span className="task-title">
          {dot ? <GroupDot group={boardGroup(todo)} className="mt-2 self-start" /> : null}
          <span
            className={cn(
              'clamp-2',
              done && 'text-muted-foreground line-through',
              !todo.title && 'text-muted-foreground',
            )}
          >
            {title}
          </span>
          {notes ? <span className="task-notes">{notes}</span> : null}
        </span>
        {due ? <span className={cn('task-due', TONE[due.tone])}>{due.text}</span> : null}
      </button>
      <MenuButton
        label={t('ui.more')}
        className="btn btn-icon task-more reveal"
        items={(button) => todoMenu(todo.id, { anchor: button })}
      >
        <Ellipsis aria-hidden />
      </MenuButton>
    </li>
  )
})
