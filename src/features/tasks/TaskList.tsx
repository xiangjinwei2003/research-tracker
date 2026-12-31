import type { Project, Todo } from '@/data/types'
import { cn } from '@/lib/cn'
import { useReorder } from '@/lib/reorder'
import { TaskRow } from './TaskRow'

interface Props {
  items: { todo: Todo; project?: Project | null }[]
  today: string
  /** 标题前显示优先级圆点（项目自己的列表）。 */
  dot?: boolean
  /** 提供时可以拖动排序，松手后给出新的顺序。 */
  onReorder?: (ids: string[]) => void
  className?: string
}

/** 单独的一组任务，不与别的分组对齐列。 */
export function TaskList({ items, today, dot, onReorder, className }: Props) {
  const reorder = useReorder(
    'todo',
    () => items.map((x) => x.todo.id),
    onReorder ?? (() => undefined),
  )
  return (
    <ul className={cn('task-grid', className)} {...(onReorder ? reorder.list : {})}>
      {items.map(({ todo, project }) => (
        <TaskRow
          key={todo.id}
          todo={todo}
          project={project}
          today={today}
          dot={dot}
          draggable={!!onReorder}
          dragging={reorder.dragging === todo.id}
          dropTarget={reorder.over === todo.id}
        />
      ))}
    </ul>
  )
}
