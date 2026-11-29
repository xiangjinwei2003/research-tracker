import { useEffect, useRef, useState } from 'react'
import { completeTodo } from './todoActions'

/** 勾选后先显示完成态，停留这么久再从列表移除，让完成动作有可见反馈。 */
const COMPLETE_DELAY_MS = 420

/**
 * 列表里勾选完成：checking 期间显示完成态，到时调用 completeTodo（带撤销提示）。
 * 组件在等待期间卸载时取消，不再完成。
 */
export function useDelayedComplete(todoId: string): { checking: boolean; complete: () => void } {
  const [checking, setChecking] = useState(false)
  const timer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (timer.current != null) window.clearTimeout(timer.current)
    },
    [],
  )
  const complete = () => {
    if (checking) return
    setChecking(true)
    timer.current = window.setTimeout(() => {
      timer.current = null
      completeTodo(todoId)
    }, COMPLETE_DELAY_MS)
  }
  return { checking, complete }
}
