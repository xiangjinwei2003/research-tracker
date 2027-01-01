import { useMemo } from 'react'
import { ArrowsOutSimple } from '@/ui/icons'
import { useToday } from '@/data/clock'
import { t } from '@/i18n'
import { dayTitle } from '@/i18n/format'
import { IconButton } from '@/ui'
import { NotesView } from './NotesView'
import { switchWindow } from './switchWindow'

/** 置顶的笔记小窗：无边框、浮在其他窗口之上，只显示今天的笔记。标题行用来拖动窗口。 */
export default function CompactNotes() {
  const today = useToday()
  const days = useMemo(() => [today], [today])
  return (
    <main className="flex h-dvh flex-col bg-sidebar">
      <header className="app-drag flex shrink-0 items-center py-1 pr-1 pl-4">
        <h1 className="mr-auto truncate text-sm font-semibold">{dayTitle(today)}</h1>
        <IconButton label={t('desktop.fullWindow')} onClick={() => void switchWindow('full')}>
          <ArrowsOutSimple aria-hidden />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-1 pb-6">
        <NotesView days={days} today={today} compact />
      </div>
    </main>
  )
}
