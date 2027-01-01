import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

interface CollapseProps {
  open: boolean
  id?: string
  className?: string
  children: ReactNode
}

/**
 * 展开与收起：高度随内容过渡，收起播放完才卸载内容。中途再点从当前高度往回走。
 * 第一次渲染就是展开的不播放。
 */
export function Collapse({ open, id, className, children }: CollapseProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'open' | 'opening' | 'closing' | 'closed'>(
    open ? 'open' : 'closed',
  )
  if (open && (state === 'closed' || state === 'closing')) setState('opening')
  if (!open && (state === 'open' || state === 'opening')) setState('closing')

  useLayoutEffect(() => {
    if (state !== 'opening' && state !== 'closing') return
    let current = true
    const running = ref.current?.getAnimations() ?? []
    void Promise.allSettled(running.map((animation) => animation.finished)).then(() => {
      if (current) setState(state === 'opening' ? 'open' : 'closed')
    })
    return () => {
      current = false
    }
  }, [state])

  if (state === 'closed') return null
  return (
    <div ref={ref} className="collapse-y" data-state={state}>
      <div>
        <div id={id} className={className}>
          {children}
        </div>
      </div>
    </div>
  )
}
