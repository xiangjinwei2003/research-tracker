import { useId, useState } from 'react'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { currentSettings, parseGoal, updateSettings } from '@/platform/settings'
import { Button, Field, Input, Modal, Textarea } from '@/ui'

/** 申请目标：原文与目标年月，存在本机设置里。 */
export default function GoalDialog({ onClose }: { onClose: () => void }) {
  const formId = useId()
  const [text, setText] = useState(() => currentSettings().goal?.text ?? '')
  const [deadline, setDeadline] = useState(() => currentSettings().goal?.deadline ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const goal = parseGoal({ text, deadline })

  const save = async (close: () => void) => {
    if (!goal) return
    setSaving(true)
    setError(null)
    try {
      await updateSettings({ goal })
      close()
    } catch (err) {
      setError(reasonOf(err))
      setSaving(false)
    }
  }

  return (
    <Modal
      title={t('phd.goal')}
      onClose={onClose}
      footer={
        <>
          {error ? (
            <p role="alert" className="min-w-0 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button
            type="submit"
            form={formId}
            variant="primary"
            className="ml-auto"
            disabled={!goal}
            pending={saving}
          >
            {t('phd.save')}
          </Button>
        </>
      }
    >
      {(close) => (
        <form
          id={formId}
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void save(close)
          }}
        >
          <Field label={t('phd.goalText')}>
            <Textarea
              data-autofocus
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <Field label={t('phd.deadline')}>
            <Input type="month" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
        </form>
      )}
    </Modal>
  )
}
