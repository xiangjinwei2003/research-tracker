import { useCallback, useEffect, useRef, useState } from 'react'
import { useStore } from '@/data/store'
import { revealTodos } from '@/features/tasks/boardFilter'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { createRunner } from '@/lib/run'
import { micErrorMessage, startRecording, type Recording } from '@/platform/recorder'
import { getSample, sampleError } from '@/platform/sample'
import { transcribe } from '@/platform/transcribe'
import { buildCaptureInput, parseCaptured } from './capturePrompt'

/**
 * starting 正在打开麦克风；recording 录音中；transcribing 转成文字；organizing 整理成任务；
 * editing 停下来由用户改文字或重试；done 已添加。
 */
type State =
  | { phase: 'starting' | 'recording' | 'transcribing' | 'organizing' }
  | { phase: 'editing'; error: string | null }
  | { phase: 'done'; ids: string[] }

/** 还没有变成任务的文字。对话框关闭后保留，再打开可以继续。 */
let draft = ''

/** 模型的回复不是 JSON 时 sample.json 报 invalid_json，写法与其他调用失败不同。 */
function organizeError(err: unknown): string {
  if (err instanceof Error) return err.message
  const { code } = (err ?? {}) as { code?: string }
  return code === 'invalid_json' ? t('capture.badResult') : sampleError(err).message
}

/**
 * 语音添加任务的流程：录音、在本机转成文字、由小模型整理、写入任务。
 * 打开即开始录音；有上次没整理完的文字时先显示文字。同一时间只有一次流程，关闭时停止。
 */
export function useVoiceCapture() {
  const [state, setState] = useState<State>(
    draft ? { phase: 'editing', error: null } : { phase: 'starting' },
  )
  const [text, setTextState] = useState(draft)
  const [runner] = useState(createRunner)
  const recording = useRef<Recording | null>(null)

  const setText = (next: string) => {
    draft = next
    setTextState(next)
  }
  const fail = (error: string) => setState({ phase: 'editing', error })

  const stop = useCallback(() => {
    runner.stop()
    recording.current?.cancel()
    recording.current = null
  }, [runner])

  const record = useCallback(async () => {
    stop()
    const run = runner.start()
    setState({ phase: 'starting' })
    try {
      const next = await startRecording()
      if (!run.current()) return next.cancel()
      recording.current = next
      setState({ phase: 'recording' })
    } catch (err) {
      if (run.current()) setState({ phase: 'editing', error: micErrorMessage(err) })
    }
  }, [runner, stop])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 打开对话框即开始录音
    if (!draft) void record()
    return stop
  }, [record, stop])

  const organize = async (words: string) => {
    const run = runner.start()
    setState({ phase: 'organizing' })
    try {
      const sample = getSample()
      if (!sample) throw new Error(t('ai.unavailable'))
      const projects = useStore.getState().projects.filter((p) => !p.archived)
      const raw = await sample.json(buildCaptureInput(words, projects, new Date()), {
        modelTier: 'quick',
        cache: false,
        signal: run.signal,
      })
      if (!run.current()) return
      const tasks = parseCaptured(raw, projects)
      if (!tasks.length) return fail(t('capture.nothing'))
      const { addTodo } = useStore.getState()
      const ids = tasks.map(({ projectId, title, endDate, priority, notes }) =>
        addTodo(projectId, {
          title,
          endDate,
          ...(priority ? { priority } : {}),
          ...(notes ? { notes } : {}),
        }),
      )
      setText('')
      setState({ phase: 'done', ids })
      revealTodos(ids)
    } catch (err) {
      if (run.current()) fail(organizeError(err))
    }
  }

  /** 结束录音。文字接在已有的后面，随即整理。 */
  const finish = async () => {
    const heard = recording.current
    if (!heard) return
    recording.current = null
    const run = runner.start()
    setState({ phase: 'transcribing' })
    try {
      const words = await transcribe(await heard.stop(), run.signal)
      if (!run.current()) return
      if (!words) return fail(t('capture.silent'))
      const all = [text.trim(), words].filter(Boolean).join('\n')
      setText(all)
      await organize(all)
    } catch (err) {
      if (run.current()) fail(reasonOf(err))
    }
  }

  return {
    state,
    text,
    setText,
    level: () => recording.current?.level() ?? 0,
    record: () => void record(),
    finish: () => void finish(),
    organize: () => void organize(text),
    /** 去掉刚添加的任务。 */
    undo: () => {
      if (state.phase !== 'done') return
      const { removeTodo } = useStore.getState()
      for (const id of state.ids) removeTodo(id)
    },
  }
}
