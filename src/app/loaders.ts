import { overlays } from '@/ui'

/** 按需加载的分区与对话框。首页随首屏加载，不在这里。 */
export const PAGE = {
  notes: () => import('@/features/notes/Notes'),
  timeline: () => import('@/features/calendar/Timeline'),
  review: () => import('@/features/focus/Review'),
  phd: () => import('@/features/phd/PhdReview'),
  archived: () => import('@/features/projects/ArchivePage'),
}

export const DIALOG = {
  project: () => import('@/features/projects/ProjectDialog'),
  todo: () => import('@/features/tasks/EditTaskDialog'),
  newTodo: () => import('@/features/tasks/NewTaskDialog'),
  prompt: () => import('@/features/prompts/TodoPromptDialog'),
  compose: () => import('@/features/notes/ComposeDialog'),
  link: () => import('@/features/notes/LinkDialog'),
  capture: () => import('@/features/capture/VoiceCaptureDialog'),
  log: () => import('@/features/focus/ManualSessionDialog'),
  subscribe: () => import('@/features/calendar/CalendarSubscribeDialog'),
  settings: () => import('@/features/settings/SettingsDialog'),
  goal: () => import('@/features/phd/GoalDialog'),
}

export const NOTES_PANE = () => import('@/features/notes/NotesPane')

/** 首屏完成、浏览器空闲时依次取回，之后切换不再等网络。返回停止函数。 */
export function prefetchWhenIdle(): () => void {
  const queue: (() => Promise<unknown>)[] = [
    overlays,
    NOTES_PANE,
    ...Object.values(DIALOG),
    ...Object.values(PAGE),
  ]
  let stopped = false
  const idle = (fn: () => void) => {
    // Safari 没有 requestIdleCallback。
    if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 2000 })
    else setTimeout(fn, 200)
  }
  const next = () => {
    const load = queue.shift()
    if (stopped || !load) return
    // 预取失败（断网）时停下，真正打开时会重新请求并报错。
    load().then(
      () => idle(next),
      () => undefined,
    )
  }
  idle(next)
  return () => {
    stopped = true
  }
}
