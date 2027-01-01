import type { Project, Todo } from '@/data/types'
import { cn } from '@/lib/cn'
import { useReorder } from '@/ui'
import { TaskRow } from './TaskRow'

interface Props {
  items: { todo: Todo; project?: Project | null }[]
  today: string
  /** 标题前显示优先级圆点（项目自己的列表）。 */
  dot?: boolean
  /** 提供时可以拖动排序，松手后给出新的顺序。这时外面要有 Flip。 */
  onReorder?: (ids: string[]) => void
  /** 可以拖到列表以外的区域，由外层的 useDropZones 处理。 */
  draggable?: boolean
  className?: string
}

/** 单独的一组任务，不与别的分组对齐列。 */
export function TaskList({ items, today, dot, onReorder, draggable, className }: Props) {
  const reorder = useReorder('todo', (ids) => onReorder?.(ids))
  return (
    <ul className={cn('task-grid', className)} {...(onReorder ? reorder : {})}>
      {items.map(({ todo, project }) => (
        <TaskRow
          key={todo.id}
          todo={todo}
          project={project}
          today={today}
          dot={dot}
          flip={`list-${todo.id}`}
          draggable={draggable || !!onReorder}
        />
      ))}
    </ul>
  )
}
