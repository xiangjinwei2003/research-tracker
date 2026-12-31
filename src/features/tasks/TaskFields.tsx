import type { RefObject } from 'react'
import { NO_PROJECT, type BoardGroup } from './taskBoard'
import type { Project } from '@/data/types'
import { DateField } from '@/shared/components/DateField'
import { Label, Textarea } from '@/shared/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select'

const GROUP_OPTIONS: { value: BoardGroup; label: string }[] = [
  { value: 'pending', label: '待分配' },
  { value: 'high', label: '高优先级' },
  { value: 'normal', label: '普通优先级' },
  { value: 'low', label: '低优先级' },
]

/** 新建与编辑任务共用的字段：项目、优先级、截止日期、备注（标题由各自的弹窗放在最上方）。 */
export function TaskFields({
  projects,
  projectId,
  onProjectChange,
  group,
  onGroupChange,
  endDate,
  onEndDateChange,
  dateControl,
  notes,
  onNotesChange,
}: {
  projects: Project[]
  /** null 为未加入项目。 */
  projectId: string | null
  onProjectChange: (id: string | null) => void
  group: BoardGroup
  onGroupChange: (g: BoardGroup) => void
  endDate: string
  onEndDateChange: (d: string) => void
  /** 新建时由标题的回车打开月历，关闭后焦点回到标题。编辑时不传。 */
  dateControl?: {
    open: boolean
    onOpenChange: (open: boolean) => void
    returnFocus: RefObject<HTMLInputElement | null>
  }
  notes: string
  onNotesChange: (n: string) => void
}) {
  return (
    <>
      <div>
        <Label htmlFor="task-project">项目</Label>
        <Select
          value={projectId ?? NO_PROJECT}
          onValueChange={(v) => onProjectChange(v === NO_PROJECT ? null : v)}
        >
          <SelectTrigger id="task-project" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_PROJECT}>未加入项目</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                <span
                  aria-hidden
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: p.color }}
                />
                {p.title || '未命名项目'}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="task-priority">优先级</Label>
          <Select value={group} onValueChange={(v) => onGroupChange(v as BoardGroup)}>
            <SelectTrigger id="task-priority" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GROUP_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor="task-date">截止日期</Label>
          <DateField id="task-date" value={endDate} onChange={onEndDateChange} {...dateControl} />
        </div>
      </div>
      <div>
        <Label htmlFor="task-notes">备注</Label>
        <Textarea id="task-notes" value={notes} onChange={(e) => onNotesChange(e.target.value)} />
      </div>
    </>
  )
}
