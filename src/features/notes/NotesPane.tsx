import { useMemo } from 'react'
import { PanelRightClose, PictureInPicture2 } from 'lucide-react'
import { noteDayLabel } from '@/data/notes'
import { useUi } from '@/data/ui'
import { today as todayIso } from '@/shared/lib/date'
import { toast } from '@/shared/lib/toast'
import { getDesktop } from '@/platform/desktop'
import { switchWindowMode } from '@/platform/windowMode'
import { NotesView } from './NotesView'
import { IconButton } from '@/shared/components/IconButton'
import { Hint } from '@/shared/components/Hint'

/** 固定在右侧的今天笔记，切换到其他分区时仍然可见。 */
export function NotesPane() {
  const goTo = useUi((s) => s.goTo)
  const togglePinned = useUi((s) => s.toggleNotesPinned)
  const today = todayIso()
  const days = useMemo(() => [today], [today])
  return (
    <aside className="notes-pane z-30 bg-sidebar" aria-label="今天的笔记">
      <div className="flex h-12 shrink-0 items-center gap-2 pl-5 pr-3">
        <Hint label="打开笔记页">
          <button
            type="button"
            onClick={() => goTo('notes')}
            className="flex min-w-0 items-baseline gap-2 rounded-sm text-left focus-ring"
          >
            <span className="text-sm font-semibold text-foreground">今天</span>
            <span className="truncate text-sm text-muted-foreground">{noteDayLabel(today)}</span>
          </button>
        </Hint>
        {getDesktop() ? (
          <IconButton
            label="置顶笔记小窗"
            onClick={() => {
              const desktop = getDesktop()
              if (desktop) {
                switchWindowMode(desktop, 'compact').catch((err: unknown) =>
                  toast({
                    message: `切换小窗失败：${err instanceof Error ? err.message : String(err)}`,
                  }),
                )
              }
            }}
            className="ml-auto"
          >
            <PictureInPicture2 size={16} />
          </IconButton>
        ) : null}
        <IconButton
          label="取消固定"
          onClick={togglePinned}
          className={getDesktop() ? undefined : 'ml-auto'}
        >
          <PanelRightClose size={16} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4">
        <NotesView days={days} today={today} compact />
      </div>
    </aside>
  )
}
