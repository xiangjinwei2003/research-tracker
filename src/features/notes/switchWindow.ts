import { reasonOf } from '@/lib/error'
import { getDesktop } from '@/platform/desktop'
import type { WindowMode } from '@/platform/settings'
import { switchWindowMode } from '@/platform/windowMode'
import { toast } from '@/ui'

/** 切换完整窗口与置顶小窗，没有切换成功时提示原因。 */
export async function switchWindow(mode: WindowMode): Promise<void> {
  const desktop = getDesktop()
  if (!desktop) return
  try {
    await switchWindowMode(desktop, mode)
  } catch (err) {
    toast(reasonOf(err))
  }
}
