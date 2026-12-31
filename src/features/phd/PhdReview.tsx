import { History, LoaderCircle, Square } from 'lucide-react'
import { useToday } from '@/data/clock'
import { useStore } from '@/data/store'
import type { MentorReview } from '@/data/types'
import { useUi } from '@/data/ui'
import { t } from '@/i18n'
import { daysBetween, isoDay } from '@/lib/date'
import { getDesktop } from '@/platform/desktop'
import { useSample } from '@/platform/sample'
import { useSettings } from '@/platform/settings'
import { Button, MenuButton, Page, Section } from '@/ui'
import { countdown, statusText, when } from './format'
import './phd.css'
import { ReviewView } from './ReviewView'
import { useMentorRun } from './useMentorRun'
import { WeekTable } from './WeekTable'

/** 最新一条评估在这些天以内时，主按钮写「重新评估」。 */
const RECENT_DAYS = 3

/**
 * 博士申请：导师评估（内置的 Claude 读工作区后写，只在桌面版），以及本周各项目的情况。
 * 评估与回复的运行状态在 useMentorRun，切到别的分区不中止。
 */
export default function PhdReview() {
  const reviews = useStore((s) => s.reviews)
  const viewId = useMentorRun((s) => s.viewId)
  const hidden = useMentorRun((s) => s.hidden)
  const sample = useSample()
  const today = useToday()
  const enabled = getDesktop() !== null && sample !== null && !hidden
  const latest = reviews[0]
  const shown = reviews.find((r) => r.id === viewId) ?? latest

  return (
    <Page
      title={t('nav.phd')}
      meta={enabled ? <GoalLine today={today} /> : null}
      actions={enabled ? <Actions reviews={reviews} today={today} /> : null}
      className="grid grid-cols-[minmax(0,1fr)] gap-8 pt-4"
    >
      <Progress />
      {shown ? (
        <ReviewView key={shown.id} review={shown} replyable={enabled && shown.id === latest.id} />
      ) : null}
      <WeekTable today={today} />
    </Page>
  )
}

function GoalLine({ today }: { today: string }) {
  const { goal } = useSettings()
  return (
    <button
      type="button"
      className="flex max-w-full gap-3 rounded-xs text-start hover:text-foreground"
      onClick={() => useUi.getState().open({ kind: 'goal' })}
    >
      {goal ? (
        <>
          <span className="truncate" title={goal.text}>
            {goal.text}
          </span>
          <span className="shrink-0 tabular-nums">{countdown(goal.deadline, today)}</span>
        </>
      ) : (
        <span className="text-accent-foreground">{t('phd.setGoal')}</span>
      )}
    </button>
  )
}

function Actions({ reviews, today }: { reviews: MentorReview[]; today: string }) {
  const { goal } = useSettings()
  const sample = useSample()
  const running = useMentorRun((s) => s.review !== null)
  const { startReview, stopReview, view } = useMentorRun.getState()
  const latest = reviews[0]
  const recent = !!latest && daysBetween(isoDay(new Date(latest.createdAt)), today) < RECENT_DAYS

  if (running)
    return (
      <Button variant="plain" onClick={stopReview}>
        <Square aria-hidden />
        {t('prompt.stop')}
      </Button>
    )
  return (
    <>
      {reviews.length > 1 ? (
        <MenuButton
          label={t('phd.history')}
          className="btn btn-icon"
          items={() => [
            {
              items: reviews.map((r) => ({
                label: [when(r.createdAt), r.result.status && statusText(r.result.status)]
                  .filter(Boolean)
                  .join('  '),
                onSelect: () => view(r.id === latest.id ? null : r.id),
              })),
            },
          ]}
        >
          <History aria-hidden />
        </MenuButton>
      ) : null}
      <Button
        variant="primary"
        disabled={!goal || !sample}
        onClick={() => {
          if (sample) void startReview(sample)
        }}
      >
        {recent ? t('phd.again') : t('phd.start')}
      </Button>
    </>
  )
}

/** 评估的进度与错误。 */
function Progress() {
  const review = useMentorRun((s) => s.review)
  const error = useMentorRun((s) => s.reviewError)
  if (review)
    return (
      <div className="text-sm text-muted-foreground">
        <p role="status" className="flex items-center gap-2 text-base text-foreground">
          <LoaderCircle aria-hidden className="size-4 animate-spin" />
          {review.reads === null ? t('phd.gathering') : t('phd.reading', { count: review.reads })}
        </p>
        {review.recent.map((item, i) => (
          <p key={i} className="truncate pl-6">
            {item}
          </p>
        ))}
      </div>
    )
  if (!error) return null
  return (
    <div className="grid gap-2">
      <p role="alert" className="text-destructive">
        {error.message}
      </p>
      {error.raw === undefined ? null : (
        <Section id="phd.raw" title={t('phd.raw')} defaultOpen={false}>
          <pre className="pt-2 font-mono text-sm wrap-anywhere whitespace-pre-wrap text-muted-foreground">
            {error.raw}
          </pre>
        </Section>
      )}
    </div>
  )
}
