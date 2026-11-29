import { useMemo } from 'react'
import { Maximize2 } from 'lucide-react'
import { noteDayLabel } from '@/data/notes'
import { today as todayIso } from '@/shared/lib/date'
import { toast } from '@/shared/lib/toast'
import { getDesktop } from '@/platform/desktop'
import { switchWindowMode } from '@/platform/windowMode'
import { NotesView } from './NotesView'
import { IconButton } from '@/shared/components/IconButton'

/**
 * 置顶的笔记小窗：无边框、浮在其他窗口之上，只显示今天的笔记。标题行用来拖动窗口，
 * 右侧按钮回到完整窗口（应用菜单「窗口」里也有同一项）。
 */
export function CompactNotes() {
  const today = todayIso()
  const days = useMemo(() => [today], [today])
  const backToFull = () => {
    const desktop = getDesktop()
    if (!desktop) return
    switchWindowMode(desktop, 'full').catch((err: unknown) =>
      toast({ message: `回到完整窗口失败：${err instanceof Error ? err.message : String(err)}` }),
    )
  }

  return (
    <div className="flex h-dvh flex-col bg-sidebar text-foreground">
      <header className="app-drag flex h-10 shrink-0 items-center gap-2 pl-4 pr-2">
        <span className="text-sm font-semibold text-foreground">今天</span>
        <span className="min-w-0 truncate text-sm text-muted-foreground">
          {noteDayLabel(today)}
        </span>
        <IconButton label="回到完整窗口" onClick={backToFull} className="ml-auto">
          <Maximize2 size={15} />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-2">
        <NotesView days={days} today={today} compact />
      </div>
    </div>
  )
}
