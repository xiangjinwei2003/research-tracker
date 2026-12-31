import { useRef, useState, type DragEvent } from 'react'
import { CalendarDays, ExternalLink, Ellipsis, Flag, StickyNote, Timer } from 'lucide-react'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { PRIORITY_META, PRIORITY_ORDER, todoPriority, type Project, type Todo } from '@/data/types'
import { dueLabel } from '@/shared/lib/date'
import { startTodoFocus } from './todoActions'
import { useDelayedComplete } from './useDelayedComplete'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/shared/ui/context-menu'
import { CONTEXT_PARTS, DROPDOWN_PARTS, type MenuParts } from '@/shared/ui/menu-parts'
import { Checkbox } from '@/shared/components/Checkbox'
import { IconButton } from '@/shared/components/IconButton'
import { DatePrompt } from '@/shared/components/DatePrompt'
import { TodoPromptDialog } from '@/features/prompts/TodoPromptDialog'
import { PromptMenuItem } from '@/features/prompts/PromptMenuItem'
import { cn } from '@/shared/lib/cn'

interface Props {
  /** 未加入项目的任务为 null。 */
  project: Project | null
  todo: Todo
  today: string
  dragging: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  onDragEnd: () => void
}

export function TaskRow({ project, todo, today, dragging, onDragStart, onDragEnd }: Props) {
  const updateTodo = useStore((s) => s.updateTodo)
  const openProject = useUi((s) => s.openProject)
  const openTodo = useUi((s) => s.openTodo)
  const { checking, complete } = useDelayedComplete(todo.id)
  const [prompting, setPrompting] = useState(false)
  // 菜单里选了「截止日期」：等菜单关闭、取消它的焦点归还后再打开月历，
  // 否则焦点回到菜单按钮时月历会当作点了外面而关闭。
  const [dating, setDating] = useState(false)
  const dateRequested = useRef(false)
  const titleRef = useRef<HTMLButtonElement>(null)
  const onMenuCloseAutoFocus = (e: Event) => {
    if (!dateRequested.current) return
    dateRequested.current = false
    e.preventDefault()
    setDating(true)
  }
  const due = dueLabel(todo.endDate, today)
  const title = todo.title || '未命名任务'
  const notes = todo.notes?.trim()

  const focus = (plannedMin: number) => startTodoFocus(todo.id, plannedMin)

  const manageItems = ({ Item, Separator, Label }: MenuParts) => (
    <>
      {project ? (
        <Item onSelect={() => openProject(project.id)}>
          <ExternalLink /> 打开项目
        </Item>
      ) : null}
      <Item onSelect={() => (dateRequested.current = true)}>
        <CalendarDays /> {todo.endDate ? '修改截止日期' : '设置截止日期'}
      </Item>
      <Separator />
      <Label>优先级</Label>
      {PRIORITY_ORDER.map((p) => (
        <Item
          key={p}
          onSelect={() => updateTodo(todo.id, { priority: p })}
          disabled={!todo.pending && todoPriority(todo) === p}
        >
          <span className={cn('size-2 rounded-full', PRIORITY_META[p].dot)} />
          {PRIORITY_META[p].label}
        </Item>
      ))}
    </>
  )

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <li
            draggable
            data-project-id={project?.id}
            data-todo-id={todo.id}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            className={cn(
              'reveal-scope relative flex items-start gap-3 rounded-lg px-2 py-1.5 transition-[background-color,opacity] hover:bg-hover data-[state=open]:bg-hover has-[[data-state=open]]:bg-hover',
              dragging && 'opacity-40',
              checking && 'opacity-60',
            )}
          >
            <Checkbox
              checked={checking}
              onChange={complete}
              label={`完成「${title}」`}
              className="mt-[4px]"
            />
            <button
              ref={titleRef}
              type="button"
              onClick={() => openTodo(todo.id)}
              className="flex min-w-0 flex-1 cursor-default flex-col rounded-sm text-left focus-ring @3xl/pane:flex-row @3xl/pane:items-baseline @3xl/pane:gap-4"
            >
              <span
                className={cn(
                  'block min-w-0 break-words text-base leading-6 text-foreground transition-colors @3xl/pane:flex-1',
                  checking && 'text-muted-foreground line-through decoration-muted-foreground',
                  !todo.title && 'italic text-muted-foreground',
                )}
              >
                {title}
              </span>
              <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-sm leading-5 text-muted-foreground @3xl/pane:mt-0 @3xl/pane:max-w-[55%] @3xl/pane:flex-nowrap @3xl/pane:justify-end">
                {project ? (
                  <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: project.color }}
                    />
                    <span className="truncate">{project.title || '未命名项目'}</span>
                  </span>
                ) : null}
                {due ? (
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 tabular-nums',
                      due.tone === 'overdue' && 'text-destructive',
                      due.tone === 'today' && 'text-today',
                    )}
                  >
                    {due.tone === 'overdue' ? <Flag size={11} strokeWidth={2.4} /> : null}
                    {due.text}
                  </span>
                ) : null}
                {notes ? (
                  <span
                    className="inline-flex min-w-0 max-w-[24rem] items-center gap-1 text-muted-foreground"
                    title={notes}
                  >
                    <StickyNote size={11} className="shrink-0" />
                    <span className="truncate">{notes}</span>
                  </span>
                ) : null}
              </span>
            </button>
            <div className="reveal -my-0.5 flex shrink-0 items-center gap-0.5">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <IconButton label="开始专注" aria-label={`专注「${title}」`}>
                    <Timer size={15} />
                  </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem onSelect={() => focus(30)}>
                    <Timer /> 专注 30 分钟
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => focus(60)}>
                    <Timer /> 专注 1 小时
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <IconButton label="更多操作" aria-label={`管理「${title}」`}>
                    <Ellipsis size={16} />
                  </IconButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent onCloseAutoFocus={onMenuCloseAutoFocus}>
                  <PromptMenuItem parts={DROPDOWN_PARTS} onSelect={() => setPrompting(true)} />
                  {manageItems(DROPDOWN_PARTS)}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <DatePrompt
              open={dating}
              value={todo.endDate}
              clearable
              align="end"
              onPick={(iso) => updateTodo(todo.id, { endDate: iso })}
              onClose={() => setDating(false)}
              input={titleRef}
            >
              <span aria-hidden className="pointer-events-none absolute bottom-0 right-2" />
            </DatePrompt>
          </li>
        </ContextMenuTrigger>
        <ContextMenuContent onCloseAutoFocus={onMenuCloseAutoFocus}>
          <PromptMenuItem parts={CONTEXT_PARTS} onSelect={() => setPrompting(true)} />
          <ContextMenuItem onSelect={() => focus(30)}>
            <Timer /> 专注 30 分钟
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => focus(60)}>
            <Timer /> 专注 1 小时
          </ContextMenuItem>
          <ContextMenuSeparator />
          {manageItems(CONTEXT_PARTS)}
        </ContextMenuContent>
      </ContextMenu>
      {prompting ? <TodoPromptDialog todoId={todo.id} onClose={() => setPrompting(false)} /> : null}
    </>
  )
}
