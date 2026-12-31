import { useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useToday } from '@/data/clock'
import { useStore } from '@/data/store'
import { PROJECT_COLOR_PRESETS } from '@/data/types'
import { t } from '@/i18n'
import { isSubmitEnter } from '@/lib/keyboard'
import { useReorder } from '@/lib/reorder'
import { Button, Empty, Input, Section } from '@/ui'
import { emptyProjectDraft } from './projectDraft'
import { ProjectRow } from './ProjectRow'

/** 首页底部的项目列表，默认收起。没有项目时引导新建。 */
export function ProjectList({ className }: { className?: string }) {
  const all = useStore((s) => s.projects)
  const projects = useMemo(() => all.filter((p) => !p.archived), [all])
  const today = useToday()
  const [adding, setAdding] = useState(false)
  const reorder = useReorder(
    'project',
    () => projects.map((p) => p.id),
    useStore.getState().reorderProjects,
  )

  const add = (
    <Button variant={projects.length ? 'plain' : 'primary'} onClick={() => setAdding(true)}>
      <Plus aria-hidden />
      {t('project.new')}
    </Button>
  )
  const form = adding ? (
    <NewProject color={nextColor(all.length)} onExit={() => setAdding(false)} />
  ) : null

  if (!projects.length) return form ?? <Empty title={t('project.empty')}>{add}</Empty>
  return (
    <Section
      id="projects"
      defaultOpen={false}
      title={t('project.title')}
      count={projects.length}
      actions={add}
      className={className}
    >
      {form}
      <ul className="-mx-2 pt-1" {...reorder.list}>
        {projects.map((p) => (
          <ProjectRow
            key={p.id}
            project={p}
            today={today}
            dragging={reorder.dragging === p.id}
            dropTarget={reorder.over === p.id}
          />
        ))}
      </ul>
    </Section>
  )
}

const nextColor = (count: number) => PROJECT_COLOR_PRESETS[count % PROJECT_COLOR_PRESETS.length]

/** 输入名称，回车或失焦创建，Esc 放弃。 */
function NewProject({ color, onExit }: { color: string; onExit: () => void }) {
  const [title, setTitle] = useState('')
  const settled = useRef(false)
  const finish = (save: boolean) => {
    if (settled.current) return
    settled.current = true
    const clean = title.trim()
    if (save && clean) useStore.getState().addProject(emptyProjectDraft(color, clean))
    onExit()
  }
  return (
    <Input
      autoFocus
      className="mt-2"
      value={title}
      placeholder={t('project.name')}
      aria-label={t('project.name')}
      onChange={(e) => setTitle(e.target.value)}
      onKeyDown={(e) => {
        if (isSubmitEnter(e)) finish(true)
        else if (e.key === 'Escape') finish(false)
      }}
      onBlur={() => finish(true)}
    />
  )
}
