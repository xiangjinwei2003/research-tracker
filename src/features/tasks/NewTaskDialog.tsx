import { useId, useRef, useState, type FormEvent } from 'react'
import { useStore } from '@/data/store'
import { useActiveProjects } from '@/data/useActiveProjects'
import { groupPatch, NO_PROJECT, type BoardGroup } from './taskBoard'
import { toast } from '@/shared/lib/toast'
import { isSubmitEnter } from '@/shared/lib/keyboard'
import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { TaskFields } from './TaskFields'

/** 新建任务的默认值：所属项目与分组。 */
export interface NewTaskTarget {
  /** null 为不加入项目，不传时用上次选的项目。 */
  projectId?: string | null
  group: BoardGroup
}

interface NewTaskProps {
  target: NewTaskTarget | null
  onClose: () => void
  /** 新建成功后回调，首页据此判断新任务是否被当前筛选隐藏。 */
  onCreated?: (todoId: string) => void
}

/**
 * 新建任务的弹窗：表单，点「创建」才写入。由发起的页面管理，因为默认项目、分组和建完后的
 * 筛选处理都取决于那个页面。target 为 null 时关闭；保持挂载，关闭时有退出动画。
 */
export function NewTaskDialog({ target, onClose, onCreated }: NewTaskProps) {
  const open = target !== null
  return (
    <CreateTask
      key={open ? 'open' : 'closed'}
      open={open}
      projectId={target?.projectId}
      group={target?.group ?? 'pending'}
      onClose={onClose}
      onCreated={onCreated}
    />
  )
}

const LAST_PROJECT_KEY = 'rt-last-task-project'

function readLastProject(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY)
  } catch {
    return null
  }
}

function writeLastProject(id: string | null) {
  try {
    localStorage.setItem(LAST_PROJECT_KEY, id ?? NO_PROJECT)
  } catch {
    /* 隐私模式下不记住，默认回到第一个项目 */
  }
}

function CreateTask({
  open,
  projectId: preferredProjectId,
  group: initialGroup,
  onClose,
  onCreated,
}: {
  open: boolean
  projectId?: string | null
  group: BoardGroup
  onClose: () => void
  onCreated?: (todoId: string) => void
}) {
  const projects = useActiveProjects()
  const addTodo = useStore((s) => s.addTodo)
  // 优先用首页筛选的项目，其次是上次新建任务时选的项目。
  const [projectId, setProjectId] = useState<string | null>(() => {
    if (preferredProjectId === null) return null
    for (const id of [preferredProjectId, readLastProject()]) {
      if (id === NO_PROJECT) return null
      if (id && projects.some((p) => p.id === id)) return id
    }
    return projects[0]?.id ?? null
  })
  const [title, setTitle] = useState('')
  const [group, setGroup] = useState<BoardGroup>(initialGroup)
  const [endDate, setEndDate] = useState('')
  const [notes, setNotes] = useState('')
  const titleRef = useRef<HTMLInputElement>(null)
  const [dateOpen, setDateOpen] = useState(false)
  // 新建任务默认要设截止日期：还没有日期时，标题里的第一次回车先弹出月历，
  // 选好后焦点回到标题，再回车创建；关掉月历不选，再回车就不带日期创建。
  const [dateAsked, setDateAsked] = useState(false)
  const formId = useId()

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const clean = title.trim()
    if (!clean) return
    writeLastProject(projectId)
    const todoId = addTodo(projectId, {
      title: clean,
      ...groupPatch(group),
      endDate,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    })
    onClose()
    onCreated?.(todoId)
    toast({ message: `已创建任务「${clean}」` })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="新建任务"
      size="md"
      footer={{
        end: (
          <>
            <Button type="button" variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" form={formId} variant="primary" disabled={!title.trim()}>
              创建
            </Button>
          </>
        ),
      }}
    >
      <form id={formId} onSubmit={submit} className="space-y-4">
        <Input
          ref={titleRef}
          data-autofocus
          aria-label="任务标题"
          className="h-9 text-base font-medium"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // 输入法组字时的回车不提交。
            if (!isSubmitEnter(e)) {
              e.preventDefault()
              return
            }
            if (title.trim() && !endDate && !dateAsked) {
              e.preventDefault()
              setDateAsked(true)
              setDateOpen(true)
            }
          }}
          placeholder="任务标题"
        />
        <TaskFields
          projects={projects}
          projectId={projectId}
          onProjectChange={setProjectId}
          group={group}
          onGroupChange={setGroup}
          endDate={endDate}
          onEndDateChange={setEndDate}
          dateControl={{
            open: dateOpen,
            onOpenChange: setDateOpen,
            returnFocus: titleRef,
          }}
          notes={notes}
          onNotesChange={setNotes}
        />
      </form>
    </Dialog>
  )
}
