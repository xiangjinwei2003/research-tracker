import { useEffect, useRef, useState } from 'react'
import { fmtCountdown } from '@/data/timer'
import { t } from '@/i18n'

const BARS = 48
const TICK_MS = 100

/** 录音中的音量波形与已录时长。波形直接改 DOM，不触发重新渲染。 */
export function LevelMeter({ level }: { level: () => number }) {
  const [seconds, setSeconds] = useState(0)
  const bars = useRef<HTMLDivElement>(null)
  const read = useRef(level)
  useEffect(() => {
    read.current = level
  })
  useEffect(() => {
    const startedAt = Date.now()
    const levels = new Array<number>(BARS).fill(0)
    const timer = window.setInterval(() => {
      levels.push(read.current())
      levels.shift()
      const spans = bars.current?.children
      if (spans)
        for (let i = 0; i < BARS; i++)
          (spans[i] as HTMLElement).style.scale = `1 ${Math.max(0.06, levels[i])}`
      setSeconds(Math.floor((Date.now() - startedAt) / 1000))
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="flex items-center gap-4 py-4">
      <div ref={bars} aria-hidden className="flex h-12 min-w-0 flex-1 justify-between">
        {Array.from({ length: BARS }, (_, i) => (
          <span key={i} className="w-[3px] rounded-full bg-ring" style={{ scale: '1 0.06' }} />
        ))}
      </div>
      <span role="timer" aria-label={t('capture.elapsed')} className="tabular-nums">
        {fmtCountdown(seconds * 1000)}
      </span>
    </div>
  )
}
