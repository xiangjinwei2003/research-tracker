import { useStore } from '@/data/store'
import { subscribeSecond } from '@/data/clock'
import { findTodo } from '@/data/selectors'
import { fmtCountdown, timerEnd, timerRemaining } from '@/data/timer'
import type { ActiveTimer, FocusSession } from '@/data/types'
import { t } from '@/i18n'
import { duration } from '@/i18n/format'
import { toast } from '@/ui'
import {
  notifyFocusDone,
  playChime,
  primeChime,
  reminder,
  requestNotifyPermission,
} from './reminder'

/**
 * 一段专注的开始、结束与放弃。侧栏、任务菜单、菜单栏都调用这里，行为一致。
 * 状态只有一份，就是 store 的 activeTimer；到点由 watchFocus 的一个定时器处理。
 */

export const FOCUS_MINUTES = [30, 60] as const

const minutesOf = (s: FocusSession) => Math.max(1, Math.round((s.endedAt - s.startedAt) / 60_000))

/** 在点击里调用：提示音与通知权限都要在用户操作中取得。 */
export function startFocus(plannedMin: number, todoId?: string): void {
  if (reminder.get()) {
    primeChime()
    void requestNotifyPermission()
  }
  const state = useStore.getState()
  const projectId = todoId ? findTodo(state, todoId)?.project?.id : undefined
  state.startTimer({ plannedMin, projectId, todoId })
}

/** 提前结束并记录。 */
export function finishFocus(): void {
  const session = useStore.getState().completeTimer({ early: true })
  toast(session ? t('focus.logged', { time: duration(minutesOf(session)) }) : t('focus.tooShort'))
}

/** 不记录，直接放弃。可以撤销。 */
export function discardFocus(): void {
  const timer = useStore.getState().activeTimer
  if (!timer) return
  useStore.getState().cancelTimer()
  toast(t('focus.discarded'), {
    action: { label: t('ui.undo'), onSelect: () => useStore.setState({ activeTimer: timer }) },
  })
}

function complete(): void {
  const session = useStore.getState().completeTimer()
  if (!session) return
  const time = duration(session.plannedMin)
  if (reminder.get()) {
    playChime()
    notifyFocusDone([session.todoTitle || session.projectTitle, time].filter(Boolean).join(' '))
  }
  toast(t('focus.done'))
}

/**
 * 到点结束，并在窗口标题显示倒计时。结束时刻由开始时刻推出：休眠、关闭后重新打开都按原定时刻记录。
 * 返回停止函数。
 */
export function watchFocus(): () => void {
  let timeout: ReturnType<typeof setTimeout> | undefined
  let stopTitle: (() => void) | undefined

  const check = () => {
    clearTimeout(timeout)
    const timer = useStore.getState().activeTimer
    if (!timer) return
    const left = timerEnd(timer) - Date.now()
    if (left <= 0) complete()
    else timeout = setTimeout(check, left)
  }
  const follow = (timer: ActiveTimer | null) => {
    check()
    stopTitle?.()
    stopTitle = undefined
    if (!timer) {
      document.title = t('app.name')
      return
    }
    stopTitle = subscribeSecond(() => {
      document.title = fmtCountdown(timerRemaining(timer, Date.now()))
    })
  }

  if (useStore.getState().activeTimer) follow(useStore.getState().activeTimer)
  const unsubscribe = useStore.subscribe((state, prev) => {
    if (state.activeTimer !== prev.activeTimer) follow(state.activeTimer)
  })
  // 系统休眠时定时器不走，回到页面时补一次。
  document.addEventListener('visibilitychange', check)
  window.addEventListener('focus', check)
  return () => {
    clearTimeout(timeout)
    stopTitle?.()
    unsubscribe()
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('focus', check)
  }
}
