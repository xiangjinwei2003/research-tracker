import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { bumpSessionsTick, resolvePendingSessions } from '@/platform/claudeSessions'
import { getDesktop } from '@/platform/desktop'
import { startDesktopIntegration, takeNotices } from '@/platform/desktopIntegration'
import { toast } from '@/ui'

/**
 * 桌面版：图标、应用菜单、恢复全局快捷键与菜单栏项，启动时积下的提示一并显示。
 * 从笔记发出的提示词配到 Claude Code 会话：打开时找一次，之后每次回到窗口（多半是从 Claude 回来）再找，
 * 并刷新笔记上显示的会话信息。会话记录是 Claude 应用的内部文件，读取失败时只提示一次。
 */
export function startDesktop(): (() => void) | undefined {
  const desktop = getDesktop()
  if (!desktop) return undefined
  for (const message of takeNotices()) toast(message)
  startDesktopIntegration(desktop).then(
    (problems) => problems.forEach((message) => toast(message)),
    (err: unknown) => toast(reasonOf(err)),
  )
  let warned = false
  const refreshSessions = () => {
    resolvePendingSessions()
      .then(bumpSessionsTick)
      .catch((err: unknown) => {
        if (warned) return
        warned = true
        toast(t('desktop.sessions', { reason: reasonOf(err) }))
      })
  }
  refreshSessions()
  window.addEventListener('focus', refreshSessions)
  return () => window.removeEventListener('focus', refreshSessions)
}
