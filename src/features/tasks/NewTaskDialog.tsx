import { useId, useRef, useState } from 'react'
import { useStore } from '@/data/store'
import type { Priority } from '@/data/types'
import { useActiveProjects } from '@/data/useActiveProjects'
import { t } from '@/i18n'
import { isSubmitEnter } from '@/lib/keyboard'
import { createPreference } from '@/lib/preference'
import { Button, Input, Modal, pickDate } from '@/ui'
import { revealTodos } from './boardFilter'
import { groupPatch, NO_PROJECT } from './taskBoard'
import { TaskFields, type TaskDraft } from './TaskFields'

/** 上次新建任务时选的项目。 */
const lastProject = createPreference<string | null>('rt-last-task-project', {
  parse: (raw) => raw,
  format: (id) => id ?? NO_PROJECT,
})

interface Props {
  target: { projectId?: string | null; group?: Priority | 'pending'; date?: string }
  onClose: () => void
}

/**
 * 新建任务。还没有日期时，标题里的第一次回车先弹出月历，选好后焦点回到标题，再回车创建；
 * 关掉月历不选，再回车就不带日期创建。
 */
export default function NewTaskDialog({ target, onClose }: Props) {
  const projects = useActiveProjects()
  const formId = useId()
  const asked = useRef(false)
  const [title, setTitle] = useState('')
  const [draft, setDraft] = useState<TaskDraft>(() => ({
    projectId: defaultProject(target.projectId, projects),
    group: target.group ?? 'pending',
    endDate: target.date ?? '',
    notes: '',
  }))
  const change = (patch: Partial<TaskDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const create = (): boolean => {
    const clean = title.trim()
    if (!clean) return false
    const { projectId, group, endDate, notes } = draft
    lastProject.set(projectId ?? NO_PROJECT)
    const id = useStore.getState().addTodo(projectId, {
      title: clean,
      ...groupPatch(group),
      endDate,
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    })
    revealTodos([id])
    return true
  }

  const onTitleKey = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    // 输入法组字时的回车不提交。
    if (!isSubmitEnter(e)) return e.preventDefault()
    if (!title.trim() || draft.endDate || asked.current) return
    e.preventDefault()
    asked.current = true
    const input = e.currentTarget
    const field = input.form?.querySelector<HTMLElement>('[data-task-date]')
    const picked = await pickDate({ anchor: field ?? input, returnFocus: input })
    if (picked) change({ endDate: picked })
  }

  return (
    <Modal
      title={t('task.new')}
      onClose={onClose}
      footer={
        <Button
          type="submit"
          form={formId}
          variant="primary"
          className="ml-auto"
          disabled={!title.trim()}
        >
          {t('task.create')}
        </Button>
      }
    >
      {(close) => (
        <form
          id={formId}
          onSubmit={(e) => {
            e.preventDefault()
            if (create()) close()
          }}
        >
          <TaskFields
            title={
              <Input
                data-autofocus
                enterKeyHint="next"
                aria-label={t('task.title')}
                placeholder={t('task.title')}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => void onTitleKey(e)}
              />
            }
            projects={projects}
            value={draft}
            onChange={change}
          />
        </form>
      )}
    </Modal>
  )
}

/** 首页筛选的项目优先，其次是上次选的项目，再次是第一个项目。 */
function defaultProject(
  preferred: string | null | undefined,
  projects: { id: string }[],
): string | null {
  if (preferred === null) return null
  for (const id of [preferred, lastProject.get()]) {
    if (id === NO_PROJECT) return null
    if (id && projects.some((p) => p.id === id)) return id
  }
  return projects[0]?.id ?? null
}
