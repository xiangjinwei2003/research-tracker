import { subscribeLocale, t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { toast } from '@/ui'
import { appIconPng } from './icons'
import { enableQuickNoteShortcut, QUICK_NOTE_KEYS, requestQuickNote } from './quickNote'
import { currentSettings } from './settings'
import { enableTray } from './tray'
import { switchWindowMode } from './windowMode'

/** 启动过程中要告诉用户的事（例如设置文件读不出、窗口选项没生效），应用渲染后用通知显示。 */
const notices: string[] = []

export function pushNotice(message: string): void {
  notices.push(message)
}

export function takeNotices(): string[] {
  return notices.splice(0, notices.length)
}

/** 应用菜单（窗口在前台时的 macOS 菜单栏）。保留 editMenu，否则 ⌘C、⌘V、⌘X 不起作用。 */
function applicationMenu(desktop: ClaudeDesktop): ClaudeDesktop.MenuItem[] {
  const compact = currentSettings().windowMode === 'compact'
  return [
    { role: 'editMenu' },
    {
      label: t('nav.notes'),
      submenu: [
        { label: t('note.add'), accelerator: 'CmdOrCtrl+Shift+N', click: () => requestQuickNote() },
      ],
    },
    {
      label: t('desktop.window'),
      submenu: [
        { role: 'minimize' },
        { role: 'close' },
        { type: 'separator' },
        {
          label: compact ? t('desktop.fullWindow') : t('desktop.miniWindow'),
          click: () => {
            switchWindowMode(desktop, compact ? 'full' : 'compact').catch((err: unknown) =>
              toast(reasonOf(err)),
            )
          },
        },
      ],
    },
  ]
}

let started = false

/**
 * 每次打开桌面版时运行一次：设置应用图标与应用菜单；用户开启过、且权限仍是允许的
 * 全局快捷键与菜单栏项重新打开（它们随窗口关闭或页面重载消失）。
 * 返回没能完成的项，由调用方显示。权限是「询问」状态的不在这里请求，只在设置里由点击请求。
 */
export async function startDesktopIntegration(desktop: ClaudeDesktop): Promise<string[]> {
  if (started) return []
  started = true
  const problems: string[] = []
  /** 每一步单独执行，同步抛出的错误也归到这一步，不影响其余步骤。 */
  const step = async (what: string, action: () => Promise<unknown>) => {
    try {
      await action()
    } catch (err) {
      problems.push(t('desktop.failed', { what, reason: reasonOf(err) }))
    }
  }
  const setMenu = () => desktop.Menu.setApplicationMenu(applicationMenu(desktop))

  await step(t('desktop.icon'), async () => desktop.app.dock.setIcon(await appIconPng()))
  await step(t('desktop.appMenu'), setMenu)
  subscribeLocale(() => {
    setMenu().catch((err) => console.warn('[research-tracker] 应用菜单没有换成新的语言。', err))
  })

  const settings = currentSettings()
  let perms: Record<ClaudeDesktop.Permission, ClaudeDesktop.PermissionState> | null = null
  await step(t('desktop.permission'), async () => {
    perms = await desktop.permissions.state()
  })
  const granted = (name: ClaudeDesktop.Permission) =>
    (perms as Record<ClaudeDesktop.Permission, ClaudeDesktop.PermissionState> | null)?.[name] ===
    'granted'
  if (settings.quickNote && granted('shortcuts')) {
    await step(t('desktop.shortcut'), async () => {
      if (!(await enableQuickNoteShortcut(desktop)))
        throw new Error(t('desktop.shortcutTaken', { keys: QUICK_NOTE_KEYS }))
    })
  }
  if (settings.menuBar && granted('menu-bar')) {
    await step(t('desktop.menuBar'), () => enableTray(desktop))
  }
  return problems
}
