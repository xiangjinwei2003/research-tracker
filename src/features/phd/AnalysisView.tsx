import { isValid, parseISO } from 'date-fns'
import { cn } from '@/shared/lib/cn'
import type { WeekDigest } from './planAnalysis'
import type { AnalysisRecord } from '@/data/types'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { fmtTime, weekLabel } from './formatters'

const STATUS_TONE: Record<string, string> = {
  完成: 'text-success',
  部分完成: 'text-today',
  未做: 'text-destructive',
}

const hoursText = (h: number | null) => (h === null ? '未知' : `${h} 小时`)

export function AnalysisView({
  record,
  current,
  digest,
}: {
  record: AnalysisRecord
  current: boolean
  digest: WeekDigest
}) {
  const { result, sources } = record
  const colorOf = new Map(digest.projects.map((p) => [p.name, p.color]))
  const start = parseISO(record.weekStart)
  const basis = [
    '当前状态.md',
    sources.review ? `周报 ${sources.review.replace(/\.md$/, '')}` : null,
    sources.commits ? `${sources.commits} 个项目目录的提交记录` : null,
    sources.scan === 'ok' ? '改动扫描' : null,
  ].filter(Boolean)

  return (
    // 列宽用 minmax(0, 1fr)：对照安排的表格有最小宽度，在窄窗口里只在自己的容器里横向滚动，不撑宽页面。
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
      <div>
        <SectionHeader title={current || !isValid(start) ? '点评' : `${weekLabel(start)}的点评`} />
        <p className="px-2 pt-3 text-base leading-7 text-foreground">{result.summary}</p>
      </div>

      {result.projects.length ? (
        <div>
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
                {row.update ? (
                  <p className="pl-4 text-sm leading-6 text-muted-foreground">{row.update}</p>
                ) : null}
                {row.comment ? (
                  <p className="pl-4 text-sm leading-6 text-foreground">{row.comment}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {result.plan.length ? (
        <div>
          <SectionHeader title="对照安排" />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse text-sm">
              <thead>
                <tr className="text-left text-sm text-muted-foreground">
                  <th className="py-2 pl-2 pr-3 font-medium">项目</th>
                  <th className="py-2 pr-3 font-medium">计划</th>
                  <th className="py-2 pr-3 font-medium">实际</th>
                  <th className="py-2 pr-3 font-medium">情况</th>
                  <th className="py-2 pr-2 font-medium">说明</th>
                </tr>
              </thead>
              <tbody>
                {result.plan.map((row, i) => (
                  <tr key={i} className="border-t-[0.5px] border-border align-top">
                    <td className="py-2 pl-2 pr-3 text-foreground">{row.item}</td>
                    <td className="whitespace-nowrap py-2 pr-3 tabular-nums text-foreground">
                      {hoursText(row.plannedHours)}
                    </td>
                    <td className="whitespace-nowrap py-2 pr-3 tabular-nums text-foreground">
                      {hoursText(row.actualHours)}
                    </td>
                    <td
                      className={cn(
                        'whitespace-nowrap py-2 pr-3',
                        STATUS_TONE[row.status] ?? 'text-muted-foreground',
                      )}
                    >
                      {row.status}
                    </td>
                    <td className="py-2 pr-2 text-muted-foreground">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {result.issues.length ? (
        <div>
          <SectionHeader title="问题与建议" />
          <ol className="grid gap-4 px-2 pt-3 text-sm">
            {result.issues.map((issue, i) => (
              <li key={i} className="grid gap-0.5">
                <p className="text-foreground">
                  {i + 1}. {issue.phenomenon}
                </p>
                {issue.impact ? (
                  <p className="pl-4 text-muted-foreground">影响：{issue.impact}</p>
                ) : null}
                {issue.suggestion ? (
                  <p className="pl-4 text-foreground">建议：{issue.suggestion}</p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {result.questions.length ? (
        <div>
          <SectionHeader title="需要你回答的问题" />
          <ol className="grid gap-1.5 px-2 pt-3 text-sm text-foreground">
            {result.questions.map((q, i) => (
              <li key={i}>
                {i + 1}. {q}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      <p className="px-2 text-sm text-muted-foreground">
        {fmtTime(record.createdAt)} 生成，依据：{basis.join('、')}
        {sources.scan === 'failed' ? `；改动扫描失败：${sources.scanNote ?? '原因未查明'}` : ''}
      </p>
    </div>
  )
}
