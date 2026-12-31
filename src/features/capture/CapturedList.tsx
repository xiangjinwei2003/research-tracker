import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { findTodo } from '@/data/selectors'
import { PRIORITY_META } from '@/data/types'
import { fmtMD } from '@/shared/lib/date'

/** 刚添加的任务，点击打开编辑。按 id 从 store 读，编辑后这里随之更新。 */
export function CapturedList({ todoIds }: { todoIds: string[] }) {
  const projects = useStore((s) => s.projects)
  const inbox = useStore((s) => s.inbox)
  const openTodo = useUi((s) => s.openTodo)
  const items = todoIds.flatMap((id) => findTodo({ projects, inbox }, id) ?? [])

  return (
    <ul className="-mx-2">
      {items.map(({ project, todo }) => (
        <li key={todo.id}>
          <button
            type="button"
            onClick={() => openTodo(todo.id)}
            className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left hover:bg-hover focus-ring"
          >
            <span className="break-words text-base">{todo.title || '未命名任务'}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              <span className="inline-flex min-w-0 items-center gap-1.5">
                {project ? (
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: project.color }}
                  />
                ) : null}
                <span className="truncate">
                  {project ? project.title || '未命名项目' : '未加入项目'}
                </span>
              </span>
              {todo.endDate ? <span className="tabular-nums">{fmtMD(todo.endDate)}</span> : null}
              {todo.pending || !todo.priority ? null : (
                <span>{PRIORITY_META[todo.priority].label}</span>
              )}
              {todo.notes ? <span className="min-w-0 break-words">{todo.notes}</span> : null}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
