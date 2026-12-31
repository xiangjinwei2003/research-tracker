import { useMemo } from 'react'
import { PanelRight, PictureInPicture2 } from 'lucide-react'
import { useToday } from '@/data/clock'
import { useUi } from '@/data/ui'
import { t } from '@/i18n'
import { dayTitle } from '@/i18n/format'
import { getDesktop } from '@/platform/desktop'
import { IconButton } from '@/ui'
import { NotesView } from './NotesView'
import { switchWindow } from './switchWindow'

/** 固定在右侧的今天笔记，切换到其他分区时仍然可见。 */
export default function NotesPane() {
  const today = useToday()
  const days = useMemo(() => [today], [today])
  const { goTo, toggleNotesPinned } = useUi.getState()
  return (
    <>
      <header className="flex shrink-0 items-center gap-1 py-3 pr-3 pl-5">
        <button
          type="button"
          className="mr-auto min-w-0 truncate rounded-xs text-sm font-semibold"
          onClick={() => goTo('notes')}
        >
          {dayTitle(today)}
        </button>
        {getDesktop() ? (
          <IconButton label={t('desktop.miniWindow')} onClick={() => void switchWindow('compact')}>
            <PictureInPicture2 aria-hidden />
          </IconButton>
        ) : null}
        <IconButton label={t('note.unpin')} active onClick={toggleNotesPinned}>
          <PanelRight aria-hidden />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-6">
        <NotesView days={days} today={today} compact />
      </div>
    </>
  )
}
