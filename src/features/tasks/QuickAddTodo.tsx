import { useRef, useState } from 'react'
import { useStore } from '@/data/store'
import { t } from '@/i18n'
import { isSubmitEnter } from '@/lib/keyboard'
import { Input, pickDate } from '@/ui'

interface Props {
  projectId: string
  /** 收起：按 Esc、失焦、在月历外点击时调用，失焦前输入的标题照常创建。不传时一直显示。 */
  onExit?: () => void
  autoFocus?: boolean
}

/** 快速添加任务：回车创建，随即弹出月历选截止日期，选完或按 Esc 回到输入框接着录入。 */
export function QuickAddTodo({ projectId, onExit, autoFocus }: Props) {
  const [draft, setDraft] = useState('')
  /** 月历打开期间输入框失焦不算离开。 */
  const picking = useRef(false)
  /** 按了 Esc：随后卸载引起的失焦不再提交草稿。 */
  const discarded = useRef(false)

  const create = (): string | null => {
    const title = draft.trim()
    setDraft('')
    return title ? useStore.getState().addTodo(projectId, { title }) : null
  }
  const submit = async (input: HTMLInputElement) => {
    const id = create()
    if (!id) return
    picking.current = true
    const picked = await pickDate({ anchor: input })
    picking.current = false
    if (picked) useStore.getState().updateTodo(id, { endDate: picked })
    // 在月历外点了别处，与输入框失焦一样收起。
    if (document.activeElement !== input) onExit?.()
  }

  return (
    <Input
      autoFocus={autoFocus}
      value={draft}
      placeholder={t('task.add')}
      aria-label={t('task.add')}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (isSubmitEnter(e)) {
          // 月历打开后焦点落在日期上，同一次按键不能再点中它。
          e.preventDefault()
          void submit(e.currentTarget)
        } else if (e.key === 'Escape' && onExit) {
          e.preventDefault()
          e.stopPropagation()
          discarded.current = true
          onExit()
        }
      }}
      onBlur={() => {
        if (!onExit || picking.current || discarded.current) return
        create()
        onExit()
      }}
    />
  )
}
