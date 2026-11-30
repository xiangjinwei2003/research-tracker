import { memo, useRef, useState } from 'react'
import { ChevronRight, ExternalLink, Plus } from 'lucide-react'
import { PROJECT_TAG_META, PROJECT_TAG_ORDER, type Project } from '@/data/types'
import { useStore } from '@/data/store'
import { upcomingTodos } from '@/data/selectors'
import { useUi } from '@/data/ui'
import { today } from '@/shared/lib/date'
import { cn } from '@/shared/lib/cn'
import { ProgressPie } from './ProgressPie'
import { ProjectTodoRow } from './ProjectTodoRow'
import { QuickAddTodo } from '@/features/tasks/QuickAddTodo'
import { IconButton } from '@/shared/components/IconButton'
import { TodoPromptDialog } from '@/features/prompts/TodoPromptDialog'
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/shared/ui/context-menu'

/** 项目拖动排序用的 dataTransfer 类型，与任务拖动区分。 */
export const PROJECT_DRAG_TYPE = 'application/x-rt-project'

/** 项目行拖动排序的回调，由 Dashboard 统一提供。 */
export interface ProjectDragHandlers {
  onDragStart: (id: string) => void
  onDragOver: (e: React.DragEvent, id: string) => void
  onDrop: (e: React.DragEvent, id: string) => void
  onDragEnd: () => void
}

interface Props {
  project: Project
  /** 为 true 时，任务可以拖入上方的任务列表。 */
  draggableTodos?: boolean
  /** 已归档列表：文字更淡，不可展开。 */
  dimmed?: boolean
  /** 提供时整行可拖动排序。 */
  drag?: ProjectDragHandlers
  /** 正在被拖动的行。 */
  dragging?: boolean
  /** 拖动经过、松手后会被占据位置的行。 */
  dropTarget?: boolean
}

/**
 * 项目列表的一行：进度饼、标题、未完成数；展开后列出未完成任务，
 * 可勾选、改日期、快速添加，也可拖到上方任务列表。
 */
export const ProjectRow = memo(function ProjectRow({
  project,
  draggableTodos = false,
  dimmed = false,
  drag,
  dragging = false,
  dropTarget = false,
}: Props) {
  const openProject = useUi((s) => s.openProject)
  const toggleProjectTag = useStore((s) => s.toggleProjectTag)
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  /** 正在为哪个任务生成提示词。 */
  const [promptTodoId, setPromptTodoId] = useState<string | null>(null)
  const openAdd = () => setAdding(true)

  const t = today()
  const total = project.todos.length
  const done = project.todos.filter((x) => x.done).length
  const remaining = total - done
  const todos = open ? upcomingTodos(project, remaining) : []
  const title = project.title || '未命名项目'

  // 右键菜单「添加任务」：等菜单关闭、焦点范围撤掉之后再展开并打开输入框，
  // 否则输入框挂载时焦点会被菜单收回。
  const addAfterMenuRef = useRef(false)
  const onMenuCloseAutoFocus = (e: Event) => {
    e.preventDefault()
    if (!addAfterMenuRef.current) return
    addAfterMenuRef.current = false
    setOpen(true)
    openAdd()
  }

  const header = (
    <div
      draggable={drag ? true : undefined}
      onDragStart={
        drag
          ? (e) => {
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData(PROJECT_DRAG_TYPE, project.id)
              drag.onDragStart(project.id)
            }
          : undefined
      }
      onDragEnd={drag?.onDragEnd}
      className={cn(
        'flex items-center gap-1 rounded-lg py-1 pl-1 pr-2 transition-colors hover:bg-hover data-[state=open]:bg-hover',
        dropTarget && 'drop-target hover:bg-accent',
      )}
    >
      <IconButton
        label={open ? '收起任务' : '展开任务'}
        aria-label={open ? `收起「${title}」的任务` : `展开「${title}」的任务`}
        aria-expanded={open}
        size="sm"
        onClick={() => setOpen((v) => !v)}
        disabled={dimmed}
        className="hover:bg-transparent disabled:invisible"
      >
        <ChevronRight
          size={14}
          strokeWidth={2.4}
          className={cn('transition-transform', open && 'rotate-90')}
        />
      </IconButton>
      <button
        type="button"
        onClick={() => openProject(project.id)}
        className="flex min-w-0 flex-1 cursor-default items-center gap-2.5 rounded-sm text-left focus-ring"
      >
        <ProgressPie color={project.color} value={total ? done / total : 0} />
        <span className="truncate text-base leading-7 text-foreground">{title}</span>
        {project.tags?.map((tag) => {
          const meta = PROJECT_TAG_META[tag]
          return (
            <span
              key={tag}
              className={cn('shrink-0 rounded-sm px-1.5 text-sm leading-5', meta.tone)}
            >
              {meta.label}
            </span>
          )
        })}
      </button>
      {remaining > 0 ? (
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {remaining}
          <span className="sr-only"> 项未完成</span>
        </span>
      ) : null}
    </div>
  )

  return (
    <>
      <li
        onDragOver={drag ? (e) => drag.onDragOver(e, project.id) : undefined}
        onDrop={drag ? (e) => drag.onDrop(e, project.id) : undefined}
        className={cn(dimmed && 'opacity-70', dragging && 'opacity-40')}
      >
        {dimmed ? (
          header
        ) : (
          <ContextMenu>
            <ContextMenuTrigger asChild>{header}</ContextMenuTrigger>
            <ContextMenuContent onCloseAutoFocus={onMenuCloseAutoFocus}>
              <ContextMenuItem onSelect={() => (addAfterMenuRef.current = true)}>
                <Plus /> 添加任务
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => openProject(project.id)}>
                <ExternalLink /> 打开项目
              </ContextMenuItem>
              <ContextMenuSeparator />
              {PROJECT_TAG_ORDER.map((tag) => (
                <ContextMenuCheckboxItem
                  key={tag}
                  checked={project.tags?.includes(tag) ?? false}
                  onCheckedChange={() => toggleProjectTag(project.id, tag)}
                >
                  {PROJECT_TAG_META[tag].label}
                </ContextMenuCheckboxItem>
              ))}
            </ContextMenuContent>
          </ContextMenu>
        )}

        {open ? (
          <div className="pb-3 pl-[25px] pr-2">
            {todos.length ? (
              <ul>
                {todos.map((todo) => (
                  <ProjectTodoRow
                    key={todo.id}
                    projectId={project.id}
                    todo={todo}
                    todayIso={t}
                    draggable={draggableTodos}
                    onPrompt={setPromptTodoId}
                  />
                ))}
              </ul>
            ) : (
              <p className="px-1.5 py-1 text-sm text-muted-foreground">
                {total ? '所有任务已完成' : '还没有任务'}
              </p>
            )}

            <div className="relative mt-0.5">
              {adding ? (
                <QuickAddTodo
                  projectId={project.id}
                  label={`为「${title}」添加任务`}
                  onExit={() => setAdding(false)}
                  autoFocus
                />
              ) : (
                <button
                  type="button"
                  onClick={openAdd}
                  className="inline-flex h-8 items-center gap-2 rounded-md px-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground focus-ring"
                >
                  <Plus size={14} /> 添加任务
                </button>
              )}
            </div>
          </div>
        ) : null}
      </li>
      {promptTodoId ? (
        <TodoPromptDialog todoId={promptTodoId} onClose={() => setPromptTodoId(null)} />
      ) : null}
    </>
  )
})
