import type { DragEvent } from 'react'
import type { Todo } from '@/data/types'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { useDelayedComplete } from '@/features/tasks/useDelayedComplete'
import { PromptMenuItem } from '@/features/prompts/PromptMenuItem'
import { IN_ARTIFACT } from '@/platform/runtime'
import { cn } from '@/shared/lib/cn'
import { Checkbox } from '@/shared/components/Checkbox'
import { DateButton } from '@/shared/components/DateButton'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/shared/ui/context-menu'
import { CONTEXT_PARTS } from '@/shared/ui/menu-parts'

interface Props {
  projectId: string
  todo: Todo
  todayIso: string
  /** 首页里的项目列表允许把任务拖到上面的分组。 */
  draggable: boolean
  /** 右键菜单的「生成提示词」。 */
  onPrompt: (todoId: string) => void
}

/** 项目列表展开后的一条任务：点击打开任务详情，勾选完成，右侧改截止日期。与首页任务行的行为一致。 */
export function ProjectTodoRow({ projectId, todo, todayIso, draggable, onPrompt }: Props) {
  const updateTodo = useStore((s) => s.updateTodo)
  const openTodo = useUi((s) => s.openTodo)
  const { checking, complete } = useDelayedComplete(todo.id)
  const title = todo.title || '未命名任务'

  const row = (
    <li
      draggable={draggable || undefined}
      onDragStart={draggable ? (e) => startDrag(e, projectId, todo.id) : undefined}
      className={cn(
        'reveal-scope flex items-center gap-2.5 rounded-md px-1.5 py-1.5 text-sm transition-[background-color,opacity] hover:bg-hover data-[state=open]:bg-hover',
        checking && 'opacity-60',
      )}
    >
      <Checkbox checked={checking} onChange={complete} label={`完成「${title}」`} />
      <button
        type="button"
        onClick={() => openTodo(todo.id)}
        className={cn(
          'min-w-0 flex-1 cursor-default truncate rounded-sm text-left text-foreground focus-ring',
          !todo.title && 'italic text-muted-foreground',
          checking && 'text-muted-foreground line-through decoration-muted-foreground',
        )}
      >
        {title}
      </button>
      <DateButton
        value={todo.endDate}
        todayIso={todayIso}
        onChange={(d) => updateTodo(todo.id, { endDate: d })}
      />
    </li>
  )
  // 网页版不能调用 Claude，任务行不加右键菜单，保留浏览器自己的菜单。
  if (!IN_ARTIFACT) return row
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent>
        <PromptMenuItem
          parts={CONTEXT_PARTS}
          separator={false}
          onSelect={() => onPrompt(todo.id)}
        />
      </ContextMenuContent>
    </ContextMenu>
  )
}

/** 拖动数据与首页任务行相同，由首页的分组接收。 */
function startDrag(e: DragEvent<HTMLLIElement>, projectId: string, todoId: string): void {
  e.dataTransfer.effectAllowed = 'move'
  const payload = JSON.stringify({ projectId, todoId })
  e.dataTransfer.setData('application/x-rt-todo', payload)
  e.dataTransfer.setData('text/plain', payload)
}
