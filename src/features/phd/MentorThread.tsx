import { useState } from 'react'
import { Square } from 'lucide-react'
import type { MentorReview } from '@/data/types'
import { useSample } from '@/platform/sample'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { Button } from '@/shared/ui/button'
import { Textarea } from '@/shared/ui/input'
import { fmtTime } from './formatters'
import { useMentorRun } from './useMentorRun'

function Turn({ who, at, text }: { who: string; at: string | null; text: string }) {
  return (
    <li className="grid gap-1">
      <p className="text-sm text-muted-foreground">
        {who}
        {at ? <span className="ml-2 tabular-nums">{fmtTime(at)}</span> : null}
      </p>
      <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{text}</p>
    </li>
  )
}

/**
 * 评估下面的对话：导师的问题作为第一条导师发言，然后是对话记录。
 * 只有最新一条评估（replyable）有回复框；回答的流式文字与错误在 useMentorRun 里。
 */
export function MentorThread({ review, replyable }: { review: MentorReview; replyable: boolean }) {
  const sample = useSample()
  const reply = useMentorRun((s) => (s.reply?.reviewId === review.id ? s.reply : null))
  const busyElsewhere = useMentorRun((s) => s.reply !== null && s.reply.reviewId !== review.id)
  const replyError = useMentorRun((s) =>
    s.replyError?.reviewId === review.id ? s.replyError.message : null,
  )
  const sendReply = useMentorRun((s) => s.sendReply)
  const stopReply = useMentorRun((s) => s.stopReply)
  const [draft, setDraft] = useState('')

  const questions = review.result.questions
  const empty = !questions.length && !review.thread.length && !reply
  if (empty && !replyable) return null

  const send = () => {
    if (!sample || !draft.trim()) return
    const text = draft
    setDraft('')
    void sendReply(sample, review.id, text)
  }

  return (
    <section aria-label="对话">
      <SectionHeader title="对话" />
      <ol className="grid gap-5 px-2 pt-3">
        {questions.length ? (
          <Turn
            who="导师"
            at={review.createdAt}
            text={questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}
          />
        ) : null}
        {review.thread.map((t, i) => (
          <Turn key={i} who={t.role === 'mentor' ? '导师' : '我'} at={t.at} text={t.text} />
        ))}
        {reply ? (
          <li className="grid gap-1">
            <p className="text-sm text-muted-foreground">导师</p>
            {reply.text ? (
              <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{reply.text}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{reply.activity ?? '正在回答'}</p>
            )}
          </li>
        ) : null}
      </ol>
      {replyable && sample ? (
        <div className="grid gap-2 px-2 pt-5">
          <Textarea
            aria-label="回复导师"
            rows={3}
            value={draft}
            disabled={!!reply}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send()
              }
            }}
          />
          <div className="flex items-center gap-3">
            {replyError ? <p className="min-w-0 text-sm text-destructive">{replyError}</p> : null}
            <div className="ml-auto flex items-center gap-1">
              {reply ? (
                <Button variant="ghost" onClick={stopReply}>
                  <Square /> 停止
                </Button>
              ) : (
                <Button variant="primary" disabled={!draft.trim() || busyElsewhere} onClick={send}>
                  发送
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
