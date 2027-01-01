import { useEffect, useRef } from 'react'
import { CircleNotch, Microphone } from '@/ui/icons'
import { useToday } from '@/data/clock'
import { findTodo } from '@/data/selectors'
import { useStore } from '@/data/store'
import { TaskList } from '@/features/tasks/TaskList'
import { t } from '@/i18n'
import { Button, Modal, Textarea } from '@/ui'
import { LevelMeter } from './LevelMeter'
import { useVoiceCapture } from './useVoiceCapture'

/** 语音添加任务：录音、整理、显示添加的任务。出错时停在文字上，可以修改、重试或接着说。 */
export default function VoiceCaptureDialog({ onClose }: { onClose: () => void }) {
  const capture = useVoiceCapture()
  const { state, text } = capture
  const { phase } = state
  const busy = phase === 'starting' || phase === 'transcribing' || phase === 'organizing'
  // 录音开始后焦点在主按钮上，说完按回车即可；添加完成后同样，按回车关闭。
  const primary = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (phase === 'recording' || phase === 'done') primary.current?.focus()
  }, [phase])

  return (
    <Modal
      title={
        phase === 'done' ? t('capture.added', { count: state.ids.length }) : t('capture.title')
      }
      onClose={onClose}
      footer={(close) => (
        <>
          {phase === 'done' ? (
            <Button
              variant="plain"
              onClick={() => {
                capture.undo()
                close()
              }}
            >
              {t('ui.undo')}
            </Button>
          ) : null}
          <span className="ml-auto" />
          {phase === 'done' || phase === 'editing' ? (
            <Button onClick={capture.record}>
              <Microphone aria-hidden />
              {phase === 'done' || text.trim() ? t('capture.more') : t('capture.record')}
            </Button>
          ) : null}
          {phase === 'done' ? (
            <Button ref={primary} variant="primary" onClick={close}>
              {t('capture.ok')}
            </Button>
          ) : phase === 'editing' ? (
            <Button variant="primary" disabled={!text.trim()} onClick={capture.organize}>
              {t('capture.organize')}
            </Button>
          ) : (
            <Button
              ref={primary}
              variant="primary"
              disabled={phase !== 'recording'}
              onClick={capture.finish}
            >
              {t('capture.finish')}
            </Button>
          )}
        </>
      )}
    >
      {phase === 'recording' ? <LevelMeter level={capture.level} /> : null}
      {phase === 'done' ? <Added ids={state.ids} /> : null}
      {phase === 'editing' || (busy && text) ? (
        <Textarea
          rows={4}
          aria-label={t('capture.words')}
          value={text}
          readOnly={busy}
          onChange={(e) => capture.setText(e.target.value)}
        />
      ) : null}
      {busy ? (
        <p role="status" className="flex items-center gap-2 py-2 text-muted-foreground">
          <CircleNotch aria-hidden className="size-4 animate-spin" />
          {t(`capture.${phase}`)}
        </p>
      ) : null}
      {phase === 'editing' && state.error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </Modal>
  )
}

/** 刚添加的任务，与首页的任务行相同，点一下打开详情。 */
function Added({ ids }: { ids: string[] }) {
  const projects = useStore((s) => s.projects)
  const inbox = useStore((s) => s.inbox)
  const items = ids.flatMap((id) => findTodo({ projects, inbox }, id) ?? [])
  return <TaskList items={items} today={useToday()} />
}
