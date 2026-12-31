import { useState } from 'react'
import { ArrowUp, Square } from 'lucide-react'
import type { MentorReview } from '@/data/types'
import { t } from '@/i18n'
import { useSample } from '@/platform/sample'
import { IconButton, Section, Textarea } from '@/ui'
import { when } from './format'
import { useMentorRun } from './useMentorRun'

/**
 * 评估下面的对话：导师的问题作为第一条，然后是对话记录。只有最新一条评估（replyable）有回复框。
 */
export function MentorThread({ review, replyable }: { review: MentorReview; replyable: boolean }) {
  const reply = useMentorRun((s) => (s.reply?.reviewId === review.id ? s.reply : null))
  const { questions } = review.result
  if (!questions.length && !review.thread.length && !reply && !replyable) return null

  return (
    <Section title={t('phd.thread')} contentClassName="grid gap-5 pt-3">
      {questions.length ? (
        <Turn
          who={t('phd.mentor')}
          at={review.createdAt}
          text={questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}
        />
      ) : null}
      {review.thread.map((turn, i) => (
        <Turn
          key={i}
          who={turn.role === 'mentor' ? t('phd.mentor') : t('phd.me')}
          at={turn.at}
          text={turn.text}
        />
      ))}
      {reply ? (
        <Turn who={t('phd.mentor')} text={reply.text || (reply.activity ?? t('phd.answering'))} />
      ) : null}
      {replyable ? <ReplyBox reviewId={review.id} /> : null}
    </Section>
  )
}

function Turn({ who, at, text }: { who: string; at?: string; text: string }) {
  return (
    <div>
      <p className="flex gap-2 text-sm text-muted-foreground">
        {who}
        {at ? <span className="tabular-nums">{when(at)}</span> : null}
      </p>
      <p className="prose">{text}</p>
    </div>
  )
}

function ReplyBox({ reviewId }: { reviewId: string }) {
  const sample = useSample()
  const busy = useMentorRun((s) => s.reply !== null)
  const error = useMentorRun((s) =>
    s.replyError?.reviewId === reviewId ? s.replyError.message : null,
  )
  const { sendReply, stopReply } = useMentorRun.getState()
  const [draft, setDraft] = useState('')
  if (!sample) return null

  const send = () => {
    if (busy || !draft.trim()) return
    setDraft('')
    void sendReply(sample, reviewId, draft)
  }
  return (
    <div>
      <div className="flex items-end gap-2">
        <Textarea
          rows={1}
          aria-label={t('phd.reply')}
          placeholder={t('phd.reply')}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing) return
            e.preventDefault()
            send()
          }}
        />
        {busy ? (
          <IconButton label={t('prompt.stop')} onClick={stopReply}>
            <Square aria-hidden />
          </IconButton>
        ) : (
          <IconButton
            label={t('phd.send')}
            shortcut="⌘↩"
            disabled={!draft.trim()}
            className="text-accent-foreground"
            onClick={send}
          >
            <ArrowUp aria-hidden />
          </IconButton>
        )}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
