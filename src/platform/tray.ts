import { useStore } from '@/data/store'
import { subscribeSecond } from '@/data/clock'
import { subscribeLocale, t } from '@/i18n'
import { discardFocus, finishFocus, startFocus } from './focusSession'
import { trayMenu, trayTitle, type TrayActions } from './trayMenu'
import { trayIconPng } from './icons'
import { showThenNote } from './quickNote'

let stop: (() => void) | null = null

function actions(desktop: ClaudeDesktop): TrayActions {
  return {
    start: startFocus,
    finish: finishFocus,
    discard: discardFocus,
    quickNote: () => showThenNote(desktop),
    open: () => {
      desktop.window
        .show()
        .catch((err: unknown) => console.warn('[research-tracker] 窗口没有拿到前面。', err))
    },
  }
}

/**
 * 打开菜单栏项并跟随计时状态：计时中每秒刷新标题，计时开始、结束或切换语言时重建菜单。
 * 需要 menu-bar 权限，由调用方先确认。窗口关闭或页面重载时菜单栏项随之消失，每次打开都要重新设置。
 * 第一次设置失败时报错。
 */
export async function enableTray(desktop: ClaudeDesktop): Promise<void> {
  stop?.()
  stop = null
  const icon = trayIconPng()
  const act = actions(desktop)
  // tray.set 是否保留上次的字段没有写明，所以每次都传完整的选项。空闲时标题传空串，清掉上一次的倒计时。
  const options = (): ClaudeDesktop.TrayOptions => {
    const timer = useStore.getState().activeTimer
    return {
      icon,
      title: trayTitle(timer, Date.now()),
      toolTip: t('app.name'),
      menu: trayMenu(timer, act),
    }
  }
  const render = () => {
    desktop.tray
      .set(options())
      .catch((err) => console.warn('[research-tracker] 菜单栏项更新失败。', err))
  }
  let stopSeconds: (() => void) | null = null
  const follow = () => {
    stopSeconds?.()
    stopSeconds = useStore.getState().activeTimer ? subscribeSecond(render) : null
  }
  await desktop.tray.set(options())
  follow()
  const unsubscribeStore = useStore.subscribe((state, prev) => {
    if (state.activeTimer === prev.activeTimer) return
    render()
    follow()
  })
  const unsubscribeLocale = subscribeLocale(render)
  stop = () => {
    stopSeconds?.()
    unsubscribeStore()
    unsubscribeLocale()
  }
}

export async function disableTray(desktop: ClaudeDesktop): Promise<void> {
  stop?.()
  stop = null
  await desktop.tray.remove()
}
