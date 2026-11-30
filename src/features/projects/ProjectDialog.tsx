import { useCallback } from 'react'
import { Trash2, Archive, ArchiveRestore } from 'lucide-react'
import { PROJECT_TAG_META, PROJECT_TAG_ORDER, type Todo } from '@/data/types'
import { useStore } from '@/data/store'
import { toast } from '@/shared/lib/toast'
import { deleteTodo } from '@/features/tasks/todoActions'
import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { Input, Textarea } from '@/shared/ui/input'
import { CollapsibleSection } from '@/shared/components/CollapsibleSection'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { QuickAddTodo } from '@/features/tasks/QuickAddTodo'
import { FolderField } from './FolderField'
import { folderName, isAbsoluteFolder } from '@/platform/claudeLink'
import { cn } from '@/shared/lib/cn'
import { ProjectColorPicker } from './ProjectColorPicker'
import { EditableTodoList } from './EditableTodoList'

interface Props {
  projectId: string
  onClose: () => void
}

/** 项目详情：改动即时保存，没有保存按钮。 */
export function ProjectDialog({ projectId, onClose }: Props) {
  const project = useStore((s) => s.projects.find((p) => p.id === projectId))
  const updateProject = useStore((s) => s.updateProject)
  const removeProject = useStore((s) => s.removeProject)
  const archiveProject = useStore((s) => s.archiveProject)
  const updateTodo = useStore((s) => s.updateTodo)
  const reorderTodos = useStore((s) => s.reorderTodos)
  const undo = useStore((s) => s.undo)

  // 回调保持稳定，记忆化的 TodoRow 只在自己那一行变化时重渲染，不会每次按键都重渲染整个列表。
  const handleTodoChange = useCallback(
    (id: string, patch: Partial<Todo>) => updateTodo(id, patch),
    [updateTodo],
  )
  const toggleProjectTag = useStore((s) => s.toggleProjectTag)
  const handleTodoRemove = useCallback((id: string) => deleteTodo(id), [])
  const handleTodoReorder = useCallback(
    (ids: string[]) => reorderTodos(projectId, ids),
    [reorderTodos, projectId],
  )

  if (!project) {
    return null
  }

  const notesFirstLine = project.notes.trim().split('\n')[0] ?? ''
  const notesSummary = notesFirstLine
    ? notesFirstLine.length > 24
      ? `${notesFirstLine.slice(0, 24)}…`
      : notesFirstLine
    : '无'

  const activeTodoCount = project.todos.filter((t) => !t.done).length

  // 删除有撤销通知和 Cmd+Z，不再额外弹确认框。
  const onDelete = () => {
    const title = project.title
    const token = removeProject(project.id)
    onClose()
    toast({
      message: `已删除项目「${title || '未命名项目'}」`,
      action: { label: '撤销', onClick: () => undo(token) },
    })
  }

  const onToggleArchive = () => {
    const wasArchived = project.archived
    const token = archiveProject(project.id, !wasArchived)
    onClose()
    toast({
      message: `${wasArchived ? '已取消归档' : '已归档'}项目「${project.title || '未命名项目'}」`,
      action: { label: '撤销', onClick: () => undo(token) },
    })
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="编辑项目"
      size="lg"
      footer={{
        start: (
          <Button variant="danger" onClick={onDelete}>
            <Trash2 /> 删除
          </Button>
        ),
        end: (
          <Button variant="ghost" onClick={onToggleArchive}>
            {project.archived ? (
              <>
                <ArchiveRestore /> 取消归档
              </>
            ) : (
              <>
                <Archive /> 归档
              </>
            )}
          </Button>
        ),
      }}
    >
      <div className="space-y-6">
        <div className="flex items-center gap-2">
          <ProjectColorPicker
            value={project.color}
            onChange={(color) => updateProject(project.id, { color })}
          />
          <Input
            id="title"
            aria-label="项目名称"
            className="h-9 flex-1 text-base font-medium"
            value={project.title}
            onChange={(e) => updateProject(project.id, { title: e.target.value })}
          />
        </div>

        <div className="-mt-2 flex flex-wrap gap-1.5" role="group" aria-label="标签">
          {PROJECT_TAG_ORDER.map((tag) => {
            const meta = PROJECT_TAG_META[tag]
            const on = project.tags?.includes(tag) ?? false
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() => toggleProjectTag(project.id, tag)}
                className={cn(
                  'focus-ring h-6 rounded-sm px-2 text-sm',
                  on ? meta.tone : 'hairline text-muted-foreground',
                )}
              >
                {meta.label}
              </button>
            )
          })}
        </div>

        <div>
          <SectionHeader as="h3" title="任务" count={`${activeTodoCount} 项未完成`} />
          <QuickAddTodo projectId={project.id} label="快速添加任务" withButton className="mt-2" />
          <EditableTodoList
            todos={project.todos}
            onChange={handleTodoChange}
            onRemove={handleTodoRemove}
            onReorder={handleTodoReorder}
          />
        </div>

        <CollapsibleSection title="备注" summary={notesSummary}>
          <Textarea
            placeholder="写给自己的备注"
            aria-label="备注"
            value={project.notes}
            onChange={(e) => updateProject(project.id, { notes: e.target.value })}
          />
        </CollapsibleSection>

        <CollapsibleSection
          title="本机目录"
          summary={project.folder ? folderName(project.folder) : '未设置'}
        >
          <FolderField
            id="project-folder"
            value={project.folder ?? ''}
            invalid={
              !!project.folder &&
              !project.folder.startsWith('~') &&
              !isAbsoluteFolder(project.folder)
            }
            onChange={(value) =>
              updateProject(project.id, { folder: value.trim() ? value : undefined })
            }
          />
        </CollapsibleSection>
      </div>
    </Dialog>
  )
}
