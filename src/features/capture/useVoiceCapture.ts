import { useEffect, useRef, useState } from 'react'
import { useStore } from '@/data/store'
import { getSample } from '@/platform/sample'
import { micErrorMessage, startRecording, type Recording } from '@/platform/recorder'
import { transcribe } from '@/platform/transcribe'
import { sampleErrorMessage } from '@/features/prompts/promptDraft'
import { buildCaptureInput, parseCaptured } from './capturePrompt'

/**
 * closed 关闭；starting 正在打开麦克风；recording 录音中；transcribing 转成文字；organizing 整理成任务；
 * editing 停下来由用户改文字或重试；done 已添加。
 */
export type CapturePhase =
  'closed' | 'starting' | 'recording' | 'transcribing' | 'organizing' | 'editing' | 'done'

/** 整理时的错误说明。模型返回的内容不是 JSON、拒绝、没有内容时的说法与写提示词不同。 */
function organizeError(err: unknown): string {
  if (err instanceof Error) return err.message
  const { code, reason } = (err ?? {}) as { code?: string; reason?: string }
  switch (code) {
    case 'invalid_json':
    case 'empty_completion':
      return '没有得到整理结果，可以再试一次'
    case 'refused':
      return 'Claude 没有处理这段话，请修改后再试'
    case 'prompt_too_large':
      return '这段话太长，请删减后再试'
    default:
      return sampleErrorMessage(code, reason).message
  }
}

/**
 * 语音添加任务的流程：录音、在本机转成文字、由小模型整理、写入任务。
 * 没有变成任务的文字保留着，关闭后再打开可以继续。onCreated 收到新任务的 id。
 */
export function useVoiceCapture(onCreated: (todoIds: string[]) => void) {
  const [phase, setPhase] = useState<CapturePhase>('closed')
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [createdIds, setCreatedIds] = useState<string[]>([])
  const recording = useRef<Recording | null>(null)
  /** 当前这一次流程。关闭或重新开始时中止，之后到达的结果不再写回界面。 */
  const run = useRef<AbortController | null>(null)

  const abort = () => {
    run.current?.abort()
    run.current = null
    recording.current?.cancel()
    recording.current = null
  }
  useEffect(() => abort, [])

  const begin = () => {
    abort()
    const ctl = new AbortController()
    run.current = ctl
    setError(null)
    return ctl.signal
  }
  const fail = (message: string) => {
    setError(message)
    setPhase('editing')
  }

  const record = async () => {
    const signal = begin()
    setPhase('starting')
    try {
      const rec = await startRecording()
      if (signal.aborted) return rec.cancel()
      recording.current = rec
      setPhase('recording')
    } catch (err) {
      if (!signal.aborted) fail(micErrorMessage(err))
    }
  }

  const organize = async (words: string) => {
    const signal = begin()
    setPhase('organizing')
    try {
      const sample = getSample()
      if (!sample) throw new Error('当前环境不能调用 Claude')
      const projects = useStore.getState().projects.filter((p) => !p.archived)
      const raw = await sample.json(buildCaptureInput(words, projects, new Date()), {
        modelTier: 'quick',
        cache: false,
        signal,
      })
      if (signal.aborted) return
      const tasks = parseCaptured(raw, projects)
      if (!tasks.length) return fail('没有找到要做的事')
      const { addTodo } = useStore.getState()
      const ids = tasks.map(({ projectId, title, endDate, priority, notes }) =>
        addTodo(projectId, {
          title,
          endDate,
          ...(priority ? { priority } : {}),
          ...(notes ? { notes } : {}),
        }),
      )
      setCreatedIds(ids)
      setText('')
      setPhase('done')
      onCreated(ids)
    } catch (err) {
      if (!signal.aborted) fail(organizeError(err))
    }
  }

  /** 结束录音。文字接在已有的后面，随即整理。 */
  const finish = async () => {
    const rec = recording.current
    const signal = run.current?.signal
    if (!rec || !signal) return
    recording.current = null
    setPhase('transcribing')
    try {
      const heard = await transcribe(await rec.stop(), signal)
      if (signal.aborted) return
      if (!heard) return fail('没有听到说话')
      const words = text.trim() ? `${text.trim()}\n${heard}` : heard
      setText(words)
      await organize(words)
    } catch (err) {
      if (!signal.aborted) fail(err instanceof Error ? err.message : String(err))
    }
  }

  return {
    phase,
    text,
    setText,
    error,
    createdIds,
    level: () => recording.current?.level() ?? 0,
    /** 打开：有上次没整理完的文字时先显示文字，否则直接开始录音。 */
    open: () => (text.trim() ? setPhase('editing') : void record()),
    record: () => void record(),
    finish: () => void finish(),
    organize: () => void organize(text),
    close: () => {
      abort()
      setError(null)
      setPhase('closed')
    },
    /** 去掉刚添加的任务并关闭。 */
    undo: () => {
      const { removeTodo } = useStore.getState()
      for (const id of createdIds) removeTodo(id)
      setPhase('closed')
    },
  }
}

export type VoiceCapture = ReturnType<typeof useVoiceCapture>
