import { useEffect, useId, useState, type FormEvent } from 'react'
import { format } from 'date-fns'
import { useStore } from '@/data/store'
import { useActiveProjects } from '@/data/useActiveProjects'
import { manualSpan, recentLabels } from './sessionStats'
import { today } from '@/shared/lib/date'
import { toast } from '@/shared/lib/toast'
import { Dialog } from '@/shared/ui/dialog'
import { DateField } from '@/shared/components/DateField'
import { Button } from '@/shared/ui/button'
import { Input, Label, Textarea } from '@/shared/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui/select'

const FREE = 'free'
const NEW = 'new'
/** 任务选择里的「不关联任务」。 */
const NO_TODO = 'none'
const HOURS = Array.from({ length: 13 }, (_, i) => i)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)

/**
 * 事项选择编码成 Select 的值：free 自由专注，new 新事项，l:名称 用过的自定义事项，p:项目。
 * 项目下的任务在单独的任务选择里选，使两个列表都不需要滚动查找。
 */
function decode(value: string): { projectId?: string; label?: string } {
  if (value.startsWith('l:')) return { label: value.slice(2) }
  if (value.startsWith('p:')) return { projectId: value.slice(2) }
  return {}
}

/** 补记时长按填写的值原样显示，例如 1 小时 15 分钟。 */
function fmtDuration(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return [h ? `${h} 小时` : '', m ? `${m} 分钟` : ''].filter(Boolean).join(' ')
}

interface Props {
  /** 打开时预填的日期（yyyy-MM-dd）；null 表示关闭。 */
  date: string | null
  onClose: () => void
}

/** 补记专注：计时器没开或忘了点时，事后填写日期、时长、事项和备注。 */
export function ManualSessionDialog({ date, onClose }: Props) {
  return date !== null ? <Form key={date} initialDate={date} onClose={onClose} /> : null
}

function Form({ initialDate, onClose }: { initialDate: string; onClose: () => void }) {
  const sessions = useStore((s) => s.sessions)
  const addManualSession = useStore((s) => s.addManualSession)

  const todayIso = today()
  const [iso, setIso] = useState(initialDate)
  const [hours, setHours] = useState('0')
  const [mins, setMins] = useState('30')
  // 默认以打开弹窗的时刻为这次专注的结束时间。
  const [end, setEnd] = useState(() => format(new Date(), 'HH:mm'))
  const [target, setTarget] = useState(FREE)
  const [todoId, setTodoId] = useState(NO_TODO)
  const [newLabel, setNewLabel] = useState('')
  const [note, setNote] = useState('')
  // 用来判断结束时间是否晚于现在；弹窗开着时每 15 秒刷新一次，提交时取当前时刻。
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [])

  const minutes = Number(hours) * 60 + Number(mins)
  const span = manualSpan({ iso, end, minutes, now })
  const labelMissing = target === NEW && !newLabel.trim()
  const error = 'error' in span ? span.error : null

  const labels = recentLabels(sessions)
  const formId = useId()
  const active = useActiveProjects()
  const picked = target.startsWith('p:') ? active.find((p) => p.id === target.slice(2)) : undefined
  const todos = picked ? picked.todos.filter((t) => !t.done && t.title.trim()) : []
  const pickTarget = (value: string) => {
    setTarget(value)
    setTodoId(NO_TODO)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const at = Date.now()
    const latest = manualSpan({ iso, end, minutes, now: at })
    if ('error' in latest || labelMissing) {
      setNow(at)
      return
    }
    const binding =
      target === NEW
        ? { label: newLabel }
        : { ...decode(target), todoId: picked && todoId !== NO_TODO ? todoId : undefined }
    addManualSession({ ...latest, ...binding, note })
    onClose()
    toast({ message: `已补记 ${fmtDuration(minutes)}专注` })
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="补记专注"
      size="md"
      footer={{
        start: error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null,
        end: (
          <>
            <Button type="button" variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              disabled={!!error || labelMissing}
            >
              {error || minutes < 1 ? '记录' : `记录 ${fmtDuration(minutes)}`}
            </Button>
          </>
        ),
      }}
    >
      <form id={formId} onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="manual-date">日期</Label>
            <DateField
              id="manual-date"
              max={todayIso}
              clearable={false}
              value={iso}
              onChange={setIso}
            />
          </div>
          <div>
            <Label htmlFor="manual-end">结束时间</Label>
            <Input
              id="manual-end"
              type="time"
              step={60}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="mono [color-scheme:dark]"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>小时</Label>
            <Select value={hours} onValueChange={setHours}>
              <SelectTrigger className="w-full mono" aria-label="小时">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HOURS.map((h) => (
                  <SelectItem key={h} value={String(h)} className="mono">
                    {String(h)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>分钟</Label>
            <Select value={mins} onValueChange={setMins}>
              <SelectTrigger className="w-full mono" aria-label="分钟">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MINUTES.map((m) => (
                  <SelectItem key={m} value={String(m)} className="mono">
                    {String(m).padStart(2, '0')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div>
          <Label>事项</Label>
          <Select value={target} onValueChange={pickTarget}>
            <SelectTrigger className="w-full" aria-label="事项">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={FREE}>自由专注</SelectItem>
              {labels.map((l) => (
                <SelectItem key={l} value={`l:${l}`}>
                  {l}
                </SelectItem>
              ))}
              <SelectItem value={NEW}>新事项</SelectItem>
              {active.length > 0 ? <SelectSeparator /> : null}
              {active.map((p) => (
                <SelectItem key={p.id} value={`p:${p.id}`}>
                  <span
                    aria-hidden
                    className="size-1.5 rounded-full"
                    style={{ background: p.color }}
                  />
                  {p.title || '未命名项目'}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {target === NEW ? (
            <Input
              autoFocus
              aria-label="新事项名称"
              placeholder="例如：英语"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="mt-2"
            />
          ) : null}
        </div>

        {todos.length > 0 ? (
          <div>
            <Label>任务</Label>
            <Select value={todoId} onValueChange={setTodoId}>
              <SelectTrigger className="w-full" aria-label="任务">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_TODO}>不关联任务</SelectItem>
                {todos.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        <div>
          <Label htmlFor="manual-note">备注</Label>
          <Textarea id="manual-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </form>
    </Dialog>
  )
}
