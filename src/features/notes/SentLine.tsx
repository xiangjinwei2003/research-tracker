import { useEffect, useState } from 'react'
import { PaperPlaneRight } from '@/ui/icons'
import type { NoteSent } from '@/data/types'
import { t } from '@/i18n'
import { clock, monthDay } from '@/i18n/format'
import { reasonOf } from '@/lib/error'
import { isoDay, today } from '@/lib/date'
import { openSchemeUrl } from '@/platform/claudeCode'
import { folderName } from '@/platform/claudeLink'
import { readSessionInfo, useSessionsTick } from '@/platform/claudeSessions'
import { continueSessionUrl, type CodeSessionInfo } from '@/platform/codeSessions'
import { getDesktop } from '@/platform/desktop'
import { toast } from '@/ui'

/** 今天只写时刻，其他日子写日期。 */
function when(ms: number): string {
  const day = isoDay(new Date(ms))
  return day === today() ? clock(ms) : monthDay(day)
}

/** 发送记录：最近一次的时间与会话标题，点一下打开会话；没有配到会话时写工作目录名。 */
export function SentLine({ sent }: { sent: NoteSent[] }) {
  const last = sent[sent.length - 1]
  const session = useSession(last.sessionId)
  const name = session?.title || (last.folder ? folderName(last.folder) : '')
  const content = (
    <>
      <PaperPlaneRight aria-hidden />
      <span className="shrink-0 tabular-nums">{when(last.at)}</span>
      {name ? <span className="truncate">{name}</span> : null}
      {session?.isArchived ? <span className="shrink-0">{t('note.archivedSession')}</span> : null}
      {sent.length > 1 ? <span className="shrink-0 tabular-nums">×{sent.length}</span> : null}
    </>
  )
  if (!session || session.isArchived) return <span className="note-meta">{content}</span>
  return (
    <button
      type="button"
      className="note-meta touch-target hover:text-foreground"
      onClick={() =>
        openSchemeUrl(continueSessionUrl(session.sessionId)).catch((err: unknown) =>
          toast(t('prompt.openFailed', { reason: reasonOf(err) })),
        )
      }
    >
      {content}
    </button>
  )
}

/** 会话的标题与状态，窗口重新获得焦点时刷新。读不到时为 null，只显示发送时间。 */
function useSession(sessionId: string | undefined): CodeSessionInfo | null {
  const tick = useSessionsTick((s) => s.tick)
  const [session, setSession] = useState<CodeSessionInfo | null>(null)
  useEffect(() => {
    if (!sessionId || !getDesktop()) return
    let alive = true
    readSessionInfo(sessionId).then(
      (info) => {
        if (alive) setSession(info)
      },
      (err: unknown) => {
        console.warn('[research-tracker] 会话信息读不到。', err)
        if (alive) setSession(null)
      },
    )
    return () => {
      alive = false
    }
  }, [sessionId, tick])
  return session
}
