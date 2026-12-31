import { ExternalLink, Trash2 } from 'lucide-react'
import { useStore } from '@/data/store'
import { findTodo } from '@/data/selectors'
import { useActiveProjects } from '@/data/useActiveProjects'
import { useUi } from '@/data/ui'
import { boardGroup, groupPatch } from './taskBoard'
import { deleteTodo } from './todoActions'
import type { Todo } from '@/data/types'
import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { TaskFields } from './TaskFields'

/**
 * 编辑已有任务的弹窗：每个字段改动即时保存，与项目详情一致。由外壳按 useUi 的 editingTodoId 打开；
 * 任务不存在（已删除）时不渲染。
 */
export function EditTaskDialog({ todoId, onClose }: { todoId: string; onClose: () => void }) {
  const openProject = useUi((s) => s.openProject)
  const projects = useActiveProjects()
  const updateTodo = useStore((s) => s.updateTodo)
  const moveTodo = useStore((s) => s.moveTodo)
  // 改项目会让任务换到另一处，所以按 todoId 找它的当前位置。
  // 选择器返回 store 里已有的引用，不新建对象，否则每次读取都判定为变化而无限重渲染。
  const project = useStore((s) => findTodo(s, todoId)?.project)
  const todo = useStore((s) => findTodo(s, todoId)?.todo)
  if (!todo) return null
  const patch = (p: Partial<Todo>) => updateTodo(todo.id, p)

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="编辑任务"
      size="md"
      footer={{
        start: (
          <Button
            variant="danger"
            onClick={() => {
              onClose()
              deleteTodo(todo.id)
            }}
          >
            <Trash2 /> 删除
          </Button>
        ),
        end: project ? (
          <Button
            variant="ghost"
            onClick={() => {
              onClose()
              openProject(project.id)
            }}
          >
            <ExternalLink /> 打开项目
          </Button>
        ) : null,
      }}
    >
      <div className="space-y-4">
        <Input
          aria-label="任务标题"
          className="h-9 text-base font-medium"
          value={todo.title}
          placeholder="未命名任务"
          onChange={(e) => patch({ title: e.target.value })}
        />
        <TaskFields
          projects={projects}
          projectId={project?.id ?? null}
          onProjectChange={(to) => moveTodo(todo.id, to)}
          group={boardGroup(todo)}
          onGroupChange={(g) => patch(groupPatch(g))}
          endDate={todo.endDate}
          onEndDateChange={(d) => patch({ endDate: d })}
          notes={todo.notes ?? ''}
          onNotesChange={(n) => patch({ notes: n })}
        />
      </div>
    </Dialog>
  )
}
