import { cn } from '@/shared/lib/cn'
import { hoursOf, type WeekDigest } from './planAnalysis'
import { SectionHeader } from '@/shared/components/SectionHeader'

/** 本周各项目与其他专注的汇总表，不需要 AI。 */
export function WeekTable({ digest }: { digest: WeekDigest }) {
  const num = (n: number, text: string) => (
    <td
      className={cn(
        'py-2 pr-2 text-right tabular-nums',
        n === 0 ? 'text-muted-foreground' : 'text-foreground',
      )}
    >
      {text}
    </td>
  )
  const hours = (min: number) => num(min, `${hoursOf(min)} 小时`)
  const empty = digest.projects.length === 0 && digest.others.length === 0
  return (
    <section aria-label="本周" className="mt-8">
      <SectionHeader
        title="本周"
        count={`专注 ${hoursOf(digest.totalMinutes)} 小时，上周 ${hoursOf(digest.prevTotalMinutes)} 小时`}
      />
      {empty ? (
        <p className="px-2 py-3 text-sm text-muted-foreground">还没有项目和专注记录</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] border-collapse text-sm">
            <thead>
              <tr className="text-left text-sm text-muted-foreground">
                <th className="py-2 pl-2 pr-3 font-medium">项目</th>
                <th className="w-24 py-2 pr-2 text-right font-medium">专注</th>
                <th className="w-24 py-2 pr-2 text-right font-medium">上周专注</th>
                <th className="w-16 py-2 pr-2 text-right font-medium">完成</th>
                <th className="w-16 py-2 pr-2 text-right font-medium">笔记</th>
              </tr>
            </thead>
            <tbody>
              {digest.projects.map((p) => (
                <tr key={p.id} className="border-t-[0.5px] border-border">
                  <td className="py-2 pl-2 pr-3">
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden
                        className="size-2 shrink-0 rounded-full"
                        style={{ background: p.color }}
                      />
                      <span className="truncate text-foreground">{p.name}</span>
                    </span>
                  </td>
                  {hours(p.minutes)}
                  {hours(p.prevMinutes)}
                  {num(p.done.length, String(p.done.length))}
                  {num(p.notes.length, String(p.notes.length))}
                </tr>
              ))}
              {digest.others.map((o) => (
                <tr key={o.name} className="border-t-[0.5px] border-border">
                  <td className="py-2 pl-2 pr-3 text-foreground">
                    <span className="pl-4">{o.name}</span>
                  </td>
                  {hours(o.minutes)}
                  {hours(o.prevMinutes)}
                  <td />
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
