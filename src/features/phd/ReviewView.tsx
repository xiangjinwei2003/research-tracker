import { ArrowRight } from 'lucide-react'
import type { MentorReview } from '@/data/types'
import { t } from '@/i18n'
import { Section } from '@/ui'
import { STATUS_TONE, statusText, when } from './format'
import { MentorThread } from './MentorThread'

/** 一条评估。replyable：最新的一条，下面有回复框。 */
export function ReviewView({ review, replyable }: { review: MentorReview; replyable: boolean }) {
  const { result, sources } = review
  const { status, issues, learning, gaps, known } = result
  return (
    <>
      <Section
        title={
          status ? (
            <span className={STATUS_TONE[status]}>{statusText(status)}</span>
          ) : (
            t('phd.assess')
          )
        }
        count={when(review.createdAt)}
        contentClassName="pt-3"
      >
        <p className="prose">{result.verdict}</p>
        {sources.problems.map((problem) => (
          <p key={problem} className="mt-2 text-sm wrap-anywhere text-destructive">
            {problem}
          </p>
        ))}
      </Section>

      {issues.length ? (
        <Section title={t('phd.issues')} contentClassName="grid gap-5 pt-3">
          {issues.map((issue, i) => (
            <div key={i} className="prose">
              <h3 className="font-semibold">{issue.problem}</h3>
              <p className="text-muted-foreground">{issue.impact}</p>
              <p>{issue.advice}</p>
            </div>
          ))}
        </Section>
      ) : null}

      {learning ? (
        <Section title={t('phd.learning')} contentClassName="pt-3">
          <p className="prose">{learning}</p>
        </Section>
      ) : null}

      {gaps.length ? (
        <Section title={t('phd.gaps')} contentClassName="pt-3">
          <dl className="gaps">
            {gaps.map((gap, i) => (
              <div key={i}>
                <dt className="font-semibold">{gap.area}</dt>
                <dd aria-label={t('phd.now')}>{gap.now}</dd>
                <dd aria-label={t('phd.needed')}>
                  <ArrowRight aria-hidden />
                  <span>{gap.needed}</span>
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      ) : null}

      <MentorThread review={review} replyable={replyable} />

      {known.length ? (
        <Section
          id="phd.known"
          title={t('phd.known')}
          count={known.length}
          contentClassName="grid gap-2 pt-3"
        >
          {known.map((fact, i) => (
            <p key={i} className="flex flex-wrap items-baseline gap-x-4">
              <span>{fact.text}</span>
              <span className="text-sm text-muted-foreground">{fact.source}</span>
            </p>
          ))}
        </Section>
      ) : null}

      <Basis review={review} />
    </>
  )
}

/** 评估依据：模型、读过的材料。默认收起。 */
function Basis({ review: { sources, model, tier } }: { review: MentorReview }) {
  const counts = [
    sources.planDir,
    sources.changedFiles != null && t('phd.files', { count: sources.changedFiles }),
    sources.commits != null && t('phd.commits', { count: sources.commits }),
    sources.sessions != null && t('phd.sessions', { count: sources.sessions }),
    model ?? tier,
  ].filter(Boolean)
  return (
    <Section
      id="phd.basis"
      title={t('phd.basis')}
      count={sources.reads.length || null}
      defaultOpen={false}
      contentClassName="grid gap-1 pt-3 text-sm wrap-anywhere text-muted-foreground"
    >
      <p className="flex flex-wrap gap-x-4 text-foreground">
        {counts.map((text) => (
          <span key={String(text)}>{text}</span>
        ))}
      </p>
      {sources.reads.map((item, i) => (
        <p key={i}>{item}</p>
      ))}
    </Section>
  )
}
