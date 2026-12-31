import { useEffect, useRef, useState } from 'react'
import { fmtCountdown } from '@/data/timer'

const BARS = 48
const TICK_MS = 100

/** 录音中的音量波形与已录时长。 */
export function LevelMeter({ level }: { level: () => number }) {
  const [levels, setLevels] = useState<number[]>(() => new Array<number>(BARS).fill(0))
  const [elapsed, setElapsed] = useState(0)
  const read = useRef(level)
  useEffect(() => {
    read.current = level
  })
  useEffect(() => {
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      setLevels((prev) => [...prev.slice(1), read.current()])
      setElapsed(Date.now() - startedAt)
    }, TICK_MS)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div className="flex items-center gap-4 py-4">
      <div aria-hidden className="flex h-12 min-w-0 flex-1 items-center justify-between">
        {levels.map((v, i) => (
          <span
            key={i}
            className="w-[3px] rounded-full bg-ring"
            style={{ height: `${Math.max(3, Math.round(v * 48))}px` }}
          />
        ))}
      </div>
      <span role="timer" aria-label="已录时长" className="text-base tabular-nums">
        {fmtCountdown(Math.floor(elapsed / 1000) * 1000)}
      </span>
    </div>
  )
}
