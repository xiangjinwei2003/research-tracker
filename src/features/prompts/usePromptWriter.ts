import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '@/i18n'
import { createRunner } from '@/lib/run'
import { getSample, sampleError, useSample } from '@/platform/sample'
import { buildPromptInput, type PromptContext } from './promptDraft'

/**
 * 一段提示词和它的生成过程。笔记的「整理」与任务的「生成提示词」共用。
 * 用内置的 Claude（sample 能力，计入用户自己的套餐）写，同一时间只有一次生成；
 * 生成中内容逐步替换，停止或失败时回到开始前的内容；组件卸载时停止，不再为剩下的部分花额度。
 */
export function usePromptWriter(initial: string, { startRunning = false } = {}) {
  const [text, setText] = useState(initial)
  /** 整理之前的内容，可以恢复。用户改过整理后的内容就不再提供。 */
  const [original, setOriginal] = useState<string | null>(null)
  const [running, setRunning] = useState(startRunning)
  const [error, setError] = useState<string | null>(null)
  const [disabled, setDisabled] = useState(false)
  const [runner] = useState(createRunner)
  const before = useRef(initial)
  const sampleReady = useSample() !== null

  useEffect(() => () => runner.stop(), [runner])

  const write = useCallback(
    async (context: PromptContext, current: string) => {
      const sample = getSample()
      if (!sample) {
        setRunning(false)
        setError(t('ai.unavailable'))
        return
      }
      const run = runner.start()
      before.current = current
      setRunning(true)
      setError(null)
      try {
        const { text: result } = await sample(buildPromptInput(context), {
          modelTier: 'default',
          cache: false,
          signal: run.signal,
          onText: ({ text: partial }) => {
            if (run.current()) setText(partial)
          },
        })
        if (!run.current()) return
        setText(result.trim())
        setOriginal(current)
      } catch (err) {
        if (!run.current()) return
        const { message, fatal } = sampleError(err)
        setText(current)
        setError(message)
        if (fatal) setDisabled(true)
      }
      setRunning(false)
    },
    [runner],
  )

  const stop = useCallback(() => {
    runner.stop()
    setRunning(false)
    setText(before.current)
  }, [runner])

  return {
    text,
    /** 用户手动修改。 */
    edit: (next: string) => {
      setText(next)
      setOriginal(null)
    },
    original,
    restore: () => {
      if (original !== null) setText(original)
      setOriginal(null)
    },
    running,
    error,
    setError,
    /** 网页版、没有授权或账号不能用时为 false。 */
    available: sampleReady && !disabled,
    write,
    stop,
  }
}

export type PromptWriter = ReturnType<typeof usePromptWriter>
