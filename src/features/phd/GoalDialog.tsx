import { useState } from 'react'
import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { Input, Label, Textarea } from '@/shared/ui/input'
import { parseGoal, updateSettings, type Goal } from '@/platform/settings'

/** 申请目标：目标原文与目标年月，存在本机设置里。 */
export function GoalDialog({
  goal,
  onClose,
  onSaved,
}: {
  goal: Goal | undefined
  onClose: () => void
  onSaved: (goal: Goal) => void
}) {
  const [text, setText] = useState(goal?.text ?? '')
  const [deadline, setDeadline] = useState(goal?.deadline ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const draft = parseGoal({ text, deadline })

  const save = async () => {
    if (!draft) return
    setSaving(true)
    setError(null)
    try {
      await updateSettings({ goal: draft })
      onSaved(draft)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="申请目标"
      size="md"
      footer={{
        start: error ? <p className="text-sm text-destructive">{error}</p> : null,
        end: (
          <>
            <Button variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button variant="primary" disabled={!draft || saving} onClick={() => void save()}>
              保存
            </Button>
          </>
        ),
      }}
    >
      <div className="grid gap-5">
        <div>
          <Label htmlFor="goal-text">目标</Label>
          <Textarea
            id="goal-text"
            data-autofocus
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="goal-deadline">目标日期</Label>
          <Input
            id="goal-deadline"
            type="month"
            className="w-44"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>
      </div>
    </Dialog>
  )
}
