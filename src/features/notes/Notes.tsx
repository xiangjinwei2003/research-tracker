import { useMemo, useState } from 'react'
import { Plus, SidebarRight } from '@/ui/icons'
import { useToday } from '@/data/clock'
import { streamDays } from '@/data/notes'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { t } from '@/i18n'
import { useSizeClass } from '@/lib/viewport'
import { Button, GlassButton, IconButton, Page } from '@/ui'
import { NotesView } from './NotesView'

/** 今天以外先显示的有内容日期数，「更早」每次再加这么多。 */
const PAGE_DAYS = 14

/** 每日笔记：今天在最上面，往下是更早有内容的日期。 */
export default function Notes() {
  const notes = useStore((s) => s.notes)
  const pinned = useUi((s) => s.notesPinned)
  const size = useSizeClass()
  const today = useToday()
  const [limit, setLimit] = useState(PAGE_DAYS)
  const { days, more } = useMemo(() => streamDays(notes, today, limit), [notes, today, limit])

  return (
    <Page
      title={t('nav.notes')}
      className="max-w-[46rem] pt-4"
      actions={
        // 右侧栏只在宽窗口出现。
        size === 'expanded' ? (
          <IconButton
            label={pinned ? t('note.unpin') : t('note.pin')}
            active={pinned}
            onClick={useUi.getState().toggleNotesPinned}
          >
            <SidebarRight aria-hidden />
          </IconButton>
        ) : null
      }
      dockCompact
      dock={
        <GlassButton label={t('note.add')} onClick={useUi.getState().requestNoteFocus}>
          <Plus aria-hidden />
        </GlassButton>
      }
    >
      <NotesView days={days} today={today} />
      {more ? (
        <Button
          variant="plain"
          className="mt-8 -ml-3"
          onClick={() => setLimit((n) => n + PAGE_DAYS)}
        >
          {t('note.earlier')}
        </Button>
      ) : null}
    </Page>
  )
}
