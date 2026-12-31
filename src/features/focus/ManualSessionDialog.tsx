import { useId, useState, type FormEvent } from 'react'
import { useStore } from '@/data/store'
import { useActiveProjects } from '@/data/useActiveProjects'
import { t } from '@/i18n'
import { clock, duration } from '@/i18n/format'
import { today } from '@/lib/date'
import { Button, DateField, Dot, Field, Input, Modal, Select, Textarea, toast } from '@/ui'
import { manualSpan, recentLabels } from './sessionStats'

const options = (values: number[]) => values.map((n) => ({ value: String(n), label: String(n) }))
const HOURS = options(Array.from({ length: 13 }, (_, i) => i))
const MINUTES = options(Array.from({ length: 12 }, (_, i) => i * 5))

/** 事项选择的值：自由专注、新事项、l:用过的事项、p:项目 id。 */
const FREE = 'free'
const NEW = 'new'

/** 补记一次专注：日期、结束时间、时长、事项与备注。 */
export default function ManualSessionDialog({
  date,
  onClose,
}: {
  date: string
  onClose: () => void
}) {
  const formId = useId()
  const projects = useActiveProjects()
  const [labels] = useState(() => recentLabels(useStore.getState().sessions))
  const [form, setForm] = useState(() => ({
    iso: date,
    // 默认刚刚结束。
    end: clock(Date.now()),
    hours: '0',
    minutes: '30',
    subject: FREE,
    todoId: '',
    label: '',
    note: '',
  }))
  const [error, setError] = useState<string | null>(null)
  const edit = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }))
    setError(null)
  }

  const minutes = Number(form.hours) * 60 + Number(form.minutes)
  const project = projects.find((p) => `p:${p.id}` === form.subject)
  const todos = project?.todos.filter((x) => !x.done && x.title.trim()) ?? []

  const submit = (e: FormEvent, close: () => void) => {
    e.preventDefault()
    const span = manualSpan({ iso: form.iso, end: form.end, minutes })
    if ('error' in span) return setError(span.error)
    if (form.subject === NEW && !form.label.trim()) return setError(t('log.badSubject'))
    useStore.getState().addManualSession({
      ...span,
      projectId: project?.id,
      todoId: form.todoId || undefined,
      label:
        form.subject === NEW
          ? form.label
          : form.subject.startsWith('l:')
            ? form.subject.slice(2)
            : undefined,
      note: form.note,
    })
    toast(t('focus.logged', { time: duration(minutes) }))
    close()
  }

  return (
    <Modal
      title={t('focus.log')}
      onClose={onClose}
      footer={
        <>
          {error ? (
            <p role="alert" className="min-w-0 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" form={formId} variant="primary" className="ml-auto">
            {t('log.save', { time: duration(minutes) })}
          </Button>
        </>
      }
    >
      {(close) => (
        <form id={formId} className="grid gap-4" onSubmit={(e) => submit(e, close)}>
          <div className="grid grid-cols-2 gap-4">
            <Field as="div" label={t('log.date')}>
              <DateField
                aria-label={t('log.date')}
                max={today()}
                clearable={false}
                value={form.iso}
                onChange={(iso) => edit({ iso })}
              />
            </Field>
            <Field label={t('log.end')}>
              <Input type="time" value={form.end} onChange={(e) => edit({ end: e.target.value })} />
            </Field>
            <Field as="div" label={t('log.hours')}>
              <Select
                label={t('log.hours')}
                value={form.hours}
                options={HOURS}
                onChange={(hours) => edit({ hours })}
              />
            </Field>
            <Field as="div" label={t('log.minutes')}>
              <Select
                label={t('log.minutes')}
                value={form.minutes}
                options={MINUTES}
                onChange={(value) => edit({ minutes: value })}
              />
            </Field>
          </div>
          <Field as="div" label={t('log.subject')}>
            <Select
              label={t('log.subject')}
              value={form.subject}
              options={[
                { value: FREE, label: t('focus.free') },
                ...projects.map((p) => ({
                  value: `p:${p.id}`,
                  label: p.title || t('ui.untitled'),
                  mark: <Dot color={p.color} />,
                })),
                ...labels.map((label) => ({ value: `l:${label}`, label })),
                { value: NEW, label: t('log.newSubject') },
              ]}
              onChange={(subject) => edit({ subject, todoId: '' })}
            />
          </Field>
          {form.subject === NEW ? (
            <Input
              aria-label={t('log.newSubject')}
              placeholder={t('log.newSubject')}
              value={form.label}
              onChange={(e) => edit({ label: e.target.value })}
            />
          ) : null}
          {todos.length ? (
            <Field as="div" label={t('log.task')}>
              <Select
                label={t('log.task')}
                value={form.todoId}
                options={[
                  { value: '', label: t('log.noTask') },
                  ...todos.map((x) => ({ value: x.id, label: x.title })),
                ]}
                onChange={(todoId) => edit({ todoId })}
              />
            </Field>
          ) : null}
          <Field label={t('log.note')}>
            <Textarea value={form.note} onChange={(e) => edit({ note: e.target.value })} />
          </Field>
        </form>
      )}
    </Modal>
  )
}
