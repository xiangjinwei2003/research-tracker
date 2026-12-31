import { memo, useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { upcomingTodos } from '@/data/selectors'
import type { Project } from '@/data/types'
import { openProject } from '@/data/ui'
import { QuickAddTodo } from '@/features/tasks/QuickAddTodo'
import { TaskList } from '@/features/tasks/TaskList'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { Button, openContextMenu } from '@/ui'
import { ProgressPie } from './ProgressPie'
import { projectMenu } from './projectMenu'
import { ProjectTags } from './ProjectTags'

interface Props {
  project: Project
  today: string
  dragging?: boolean
  dropTarget?: boolean
}

/** 项目列表的一行：进度、名称、标签、未完成数。展开后列出未完成的任务，可以拖到上方的分组。 */
export const ProjectRow = memo(function ProjectRow({
  project,
  today,
  dragging = false,
  dropTarget = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const total = project.todos.length
  const remaining = project.todos.filter((x) => !x.done).length
  const title = project.title || t('ui.untitled')

  return (
    <li
      draggable
      data-project-id={project.id}
      className={cn('rounded-lg', dragging && 'opacity-40', dropTarget && 'drop-target')}
    >
      <div
        className="project-row"
        onContextMenu={(e) =>
          openContextMenu(
            e,
            projectMenu(project.id, {
              onAdd: () => {
                setOpen(true)
                setAdding(true)
              },
            }),
          )
        }
      >
        <button
          type="button"
          className="btn btn-icon hover:bg-transparent"
          aria-label={title}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronRight aria-hidden className={cn('transition-[rotate]', open && 'rotate-90')} />
        </button>
        <button type="button" className="project-open" onClick={() => openProject(project.id)}>
          <ProgressPie color={project.color} value={total ? (total - remaining) / total : 0} />
          <span className="truncate">{title}</span>
          <span className="contents max-md:hidden">
            <ProjectTags tags={project.tags} />
          </span>
          {remaining ? (
            <span
              className="ml-auto text-sm tabular-nums text-muted-foreground"
              aria-label={t('project.remaining', { count: remaining })}
            >
              {remaining}
            </span>
          ) : null}
        </button>
      </div>
      {open ? (
        <div className="pr-2 pb-3 pl-8">
          <TaskList
            dot
            today={today}
            items={upcomingTodos(project, today, remaining).map((todo) => ({ todo }))}
          />
          {adding ? (
            <QuickAddTodo projectId={project.id} autoFocus onExit={() => setAdding(false)} />
          ) : (
            <Button variant="plain" className="-ml-3" onClick={() => setAdding(true)}>
              <Plus aria-hidden />
              {t('task.add')}
            </Button>
          )}
        </div>
      ) : null}
    </li>
  )
})
