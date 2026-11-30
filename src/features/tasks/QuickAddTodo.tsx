import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from '@/data/store'
import { isSubmitEnter } from '@/shared/lib/keyboard'
import { cn } from '@/shared/lib/cn'
import { DatePrompt } from '@/shared/components/DatePrompt'
import { Hint } from '@/shared/components/Hint'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'

interface Props {
  projectId: string
  /** 输入框的读屏名称。 */
  label: string
  /**
   * 收起快速添加：按 Esc、失焦、在月历外点击时调用，失焦前输入的标题照常创建。
   * 不传时输入框一直显示（项目详情）。
   */
  onExit?: () => void
  /** 输入框右侧显示「添加任务」按钮。 */
  withButton?: boolean
  autoFocus?: boolean
  className?: string
}

/**
 * 快速添加任务：输入标题按回车创建，随即弹出月历选截止日期，选完或按 Esc 回到输入框接着录入。
 * 输入法组字时的回车不提交。项目列表与项目详情共用。
 */
export function QuickAddTodo({
  projectId,
  label,
  onExit,
  withButton = false,
  autoFocus,
  className,
}: Props) {
  const addTodo = useStore((s) => s.addTodo)
  const updateTodo = useStore((s) => s.updateTodo)
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  /** 刚建好、正在选截止日期的任务。ref 供失焦时同步判断：焦点移进月历时不收起。 */
  const [datingId, setDatingId] = useState<string | null>(null)
  const datingRef = useRef<string | null>(null)
  /** 按了 Esc：随后卸载引起的失焦不再提交草稿。 */
  const discardedRef = useRef(false)

  const create = (): string | null => {
    const title = draft.trim()
    setDraft('')
    return title ? addTodo(projectId, { title }) : null
  }
  const submit = () => {
    const id = create()
    if (!id) return
    datingRef.current = id
    setDatingId(id)
  }

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <DatePrompt
        open={datingId !== null}
        onPick={(iso) => {
          if (datingRef.current) updateTodo(datingRef.current, { endDate: iso })
        }}
        onClose={(left) => {
          datingRef.current = null
          setDatingId(null)
          // 在月历外点了别处，与输入框失焦一样收起。
          if (left) onExit?.()
        }}
        input={inputRef}
      >
        <Input
          ref={inputRef}
          autoFocus={autoFocus}
          value={draft}
          placeholder="任务标题"
          aria-label={label}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (isSubmitEnter(e)) {
              // 这次回车到此为止：月历打开后焦点落在日期上，同一次按键不能再点中它。
              e.preventDefault()
              submit()
            } else if (e.key === 'Escape' && onExit) {
              e.preventDefault()
              discardedRef.current = true
              setDraft('')
              onExit()
            }
          }}
          onBlur={() => {
            if (!onExit || datingRef.current || discardedRef.current) return
            create()
            onExit()
          }}
        />
      </DatePrompt>
      {withButton ? (
        <Hint label="添加任务">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={submit}
            disabled={!draft.trim()}
            aria-label="添加任务"
          >
            <Plus />
          </Button>
        </Hint>
      ) : null}
    </div>
  )
}
