import type { ReactNode } from 'react'
import type { Project } from '@/data/types'
import { t } from '@/i18n'
import { DateField, Dot, Field, Select, Textarea } from '@/ui'
import { GroupDot } from './GroupDot'
import { BOARD_GROUPS, NO_PROJECT, type BoardGroup } from './taskBoard'

export interface TaskDraft {
  /** null 为不加入项目。 */
  projectId: string | null
  group: BoardGroup
  endDate: string
  notes: string
}

/** 新建与编辑任务共用的字段：标题在最上方，其下为项目、优先级、日期、备注。 */
export function TaskFields({
  title,
  projects,
  value,
  onChange,
}: {
  title: ReactNode
  projects: Project[]
  value: TaskDraft
  onChange: (patch: Partial<TaskDraft>) => void
}) {
  return (
    <div className="grid gap-4">
      {title}
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field as="div" label={t('task.project')} className="col-span-full">
          <Select
            label={t('task.project')}
            value={value.projectId ?? NO_PROJECT}
            onChange={(id) => onChange({ projectId: id === NO_PROJECT ? null : id })}
            options={[
              { value: NO_PROJECT, label: t('task.noProject'), mark: <Dot hollow /> },
              ...projects.map((p) => ({
                value: p.id,
                label: p.title || t('ui.untitled'),
                mark: <Dot color={p.color} />,
              })),
            ]}
          />
        </Field>
        <Field as="div" label={t('task.priority')}>
          <Select
            label={t('task.priority')}
            value={value.group}
            onChange={(group) => onChange({ group })}
            options={BOARD_GROUPS.map((group) => ({
              value: group,
              label: t(`task.level.${group}`),
              mark: <GroupDot group={group} />,
            }))}
          />
        </Field>
        <Field as="div" label={t('task.due')}>
          <DateField
            aria-label={t('task.due')}
            data-task-date
            value={value.endDate}
            onChange={(endDate) => onChange({ endDate })}
          />
        </Field>
      </div>
      <Textarea
        aria-label={t('task.notes')}
        placeholder={t('task.notes')}
        value={value.notes}
        onChange={(e) => onChange({ notes: e.target.value })}
      />
    </div>
  )
}
