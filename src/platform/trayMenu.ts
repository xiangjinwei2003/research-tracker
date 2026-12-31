import { fmtCountdown, timerRemaining, timerSubject } from '@/data/timer'
import type { ActiveTimer } from '@/data/types'
import { t } from '@/i18n'
import { duration } from '@/i18n/format'

export interface TrayActions {
  start: (plannedMin: number) => void
  finish: () => void
  discard: () => void
  quickNote: () => void
  open: () => void
}

/** 菜单栏的菜单。计时中显示任务名、结束与放弃；空闲时显示开始专注。 */
export function trayMenu(
  timer: ActiveTimer | null,
  act: TrayActions,
): ClaudeDesktop.TrayMenuItem[] {
  const start = (minutes: number) => ({
    label: t('task.focus', { time: duration(minutes) }),
    click: () => act.start(minutes),
  })
  return [
    ...(timer
      ? [
          { label: timerSubject(timer) ?? t('focus.free'), enabled: false },
          { label: t('focus.finish'), click: act.finish },
          { label: t('focus.discard'), click: act.discard },
        ]
      : [start(30), start(60)]),
    { type: 'separator' as const },
    { label: t('note.add'), click: act.quickNote },
    { label: t('desktop.open', { app: t('app.name') }), click: act.open },
  ]
}

/** 菜单栏标题：计时中为剩余时间，空闲时只有图标。 */
export function trayTitle(timer: ActiveTimer | null, now: number): string {
  return timer ? fmtCountdown(timerRemaining(timer, now)) : ''
}
