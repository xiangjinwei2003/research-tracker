import { useState } from 'react'
import { useStore } from '@/data/store'
import type { CheckStatus, MentorReview } from '@/data/types'
import { cn } from '@/shared/lib/cn'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { STATUS_TONE, fmtTime } from './formatters'
import { MentorThread } from './MentorThread'

const CHECK_TONE: Record<CheckStatus, string> = {
  完成: 'text-success',
  部分完成: 'text-today',
  未做: 'text-destructive',
  看不到: 'text-muted-foreground',
}

/** 评估依据：申请计划目录、改动文件、提交、会话，没有的项不写。 */
function basisText(sources: MentorReview['sources']): string {
  return [
    sources.planDir ? `申请计划 ${sources.planDir}` : null,
    sources.changedFiles != null ? `改动文件 ${sources.changedFiles} 个` : null,
    sources.commits != null ? `提交 ${sources.commits} 次` : null,
    sources.sessions != null ? `会话 ${sources.sessions} 个` : null,
  ]
    .filter(Boolean)
    .join('，')
}

/** 一条评估。replyable：最新的一条，下面有回复框。 */
export function ReviewView({ review, replyable }: { review: MentorReview; replyable: boolean }) {
  const projects = useStore((s) => s.projects)
  const [readsOpen, setReadsOpen] = useState(false)
  const { result, sources } = review
  const colorOf = new Map(projects.map((p) => [p.title, p.color]))
  const basis = basisText(sources)
  const model = review.model ?? `${review.tier} 档位`

  return (
    // 列宽用 minmax(0, 1fr)：距离目标的表格有最小宽度，在窄窗口里只在自己的容器里横向滚动，不撑宽页面。
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <section aria-label="评估">
        <SectionHeader
          title="评估"
          count={
            <>
              {fmtTime(review.createdAt)}
              {result.status ? (
                <span className={cn('ml-2', STATUS_TONE[result.status])}>{result.status}</span>
              ) : null}
            </>
          }
        />
        <p className="whitespace-pre-wrap px-2 pt-3 text-base leading-7 text-foreground">
          {result.verdict}
        </p>
      </section>

      {result.issues.length ? (
        <section aria-label="问题与建议">
          <SectionHeader title="问题与建议" />
          <ol className="grid gap-4 px-2 pt-3 text-sm leading-6">
            {result.issues.map((issue, i) => (
              <li key={i} className="grid gap-0.5">
                <p className="text-foreground">
                  {i + 1}. {issue.problem}
                </p>
                <p className="pl-4 text-muted-foreground">影响：{issue.impact}</p>
                <p className="pl-4 text-foreground">建议：{issue.advice}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {result.next.length ? (
        <section aria-label="下周">
          <SectionHeader title="下周" />
          <ul>
            {result.next.map((n, i) => (
              <li
                key={i}
                className="flex items-baseline gap-4 border-b-[0.5px] border-border px-2 py-2.5 text-sm leading-6 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-foreground">{n.task}</p>
                  <p className="text-muted-foreground">{n.deliverable}</p>
                </div>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {n.hours === null ? '' : `${n.hours} 小时`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.checks.length ? (
        <section aria-label="上次安排">
          <SectionHeader title="上次安排" />
          <ul>
            {result.checks.map((c, i) => (
              <li
                key={i}
                className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 border-b-[0.5px] border-border px-2 py-2.5 text-sm leading-6 last:border-b-0"
              >
                <p className="text-foreground">{c.item}</p>
                <span className={cn('shrink-0', CHECK_TONE[c.status])}>{c.status}</span>
                {c.note ? <p className="col-span-2 text-muted-foreground">{c.note}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.learning ? (
        <section aria-label="学习">
          <SectionHeader title="学习" />
          <p className="whitespace-pre-wrap px-2 pt-3 text-sm leading-6 text-foreground">
            {result.learning}
          </p>
        </section>
      ) : null}

      {result.projects.length ? (
        <section aria-label="各项目">
          <SectionHeader title="各项目" />
          <ul>
            {result.projects.map((row, i) => (
              <li
                key={i}
                className="grid gap-1 border-b-[0.5px] border-border px-2 py-3 last:border-b-0"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full bg-muted-foreground"
                    style={
                      colorOf.has(row.name) ? { background: colorOf.get(row.name) } : undefined
                    }
                  />
                  {row.name}
                </p>
                {row.done ? (
                  <p className="pl-4 text-sm leading-6 text-muted-foreground">{row.done}</p>
                ) : null}
                {row.comment ? (
                  <p className="pl-4 text-sm leading-6 text-foreground">{row.comment}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result.gaps.length ? (
        <section aria-label="距离目标">
          <SectionHeader title="距离目标" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-sm leading-6">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <th className="w-[16%] py-2 pl-2 pr-3 font-medium">方面</th>
                  <th className="w-[28%] py-2 pr-3 font-medium">现在</th>
                  <th className="w-[28%] py-2 pr-3 font-medium">需要</th>
                  <th className="py-2 pr-2 font-medium">下一步</th>
                </tr>
              </thead>
              <tbody>
                {result.gaps.map((g, i) => (
                  <tr key={i} className="border-t-[0.5px] border-border align-top">
                    <td className="py-2 pl-2 pr-3 text-foreground">{g.area}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{g.now}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{g.needed}</td>
                    <td className="py-2 pr-2 text-foreground">{g.next}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <MentorThread review={review} replyable={replyable} />

      <div className="px-2 text-sm text-muted-foreground">
        <p>
          {fmtTime(review.createdAt)} 生成，{model}
          {basis ? `，依据：${basis}` : ''}
          {sources.reads.length ? (
            <>
              ，
              <button
                type="button"
                aria-expanded={readsOpen}
                onClick={() => setReadsOpen((v) => !v)}
                className="rounded-sm text-accent-foreground hover:underline focus-ring"
              >
                读了 {sources.reads.length} 项
              </button>
            </>
          ) : null}
        </p>
        {readsOpen ? (
          <ol className="mt-2 grid gap-0.5 break-all">
            {sources.reads.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
        ) : null}
        {sources.problems.length ? (
          <p className="mt-1 break-all text-destructive">
            汇总时的问题：{sources.problems.join('；')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
