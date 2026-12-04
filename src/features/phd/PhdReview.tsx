import { useMemo, useState } from 'react'
import { parseISO } from 'date-fns'
import { ChevronDown, GraduationCap, Square } from 'lucide-react'
import { useStore } from '@/data/store'
import { today } from '@/shared/lib/date'
import { cn } from '@/shared/lib/cn'
import { getDesktop } from '@/platform/desktop'
import { useSample } from '@/platform/sample'
import { currentSettings, type Goal } from '@/platform/settings'
import { PageHeader } from '@/shared/components/PageHeader'
import { CollapsibleSection } from '@/shared/components/CollapsibleSection'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { weekDigest, weekRange } from './weekDigest'
import { goalCountdown } from './mentorPrompt'
import { STATUS_TONE, fmtTime } from './formatters'
import { useMentorRun } from './useMentorRun'
import { GoalDialog } from './GoalDialog'
import { ReviewView } from './ReviewView'
import { WeekTable } from './WeekTable'

/** 最新一条评估在这个时间内时，主按钮写「重新评估」。 */
const RECENT_MS = 3 * 24 * 60 * 60 * 1000

/**
 * 博士申请：导师评估（内置的 Claude 读工作区后写，只在桌面版），以及本周各项目的专注、完成和笔记。
 * 评估与回复的运行状态在 useMentorRun，切到别的分区不中止。
 */
export function PhdReview() {
  const projects = useStore((s) => s.projects)
  const sessions = useStore((s) => s.sessions)
  const notes = useStore((s) => s.notes)
  const reviews = useStore((s) => s.reviews)

  const run = useMentorRun((s) => s.review)
  const reviewError = useMentorRun((s) => s.reviewError)
  const hidden = useMentorRun((s) => s.hidden)
  const viewId = useMentorRun((s) => s.viewId)
  const view = useMentorRun((s) => s.view)
  const startReview = useMentorRun((s) => s.startReview)
  const stopReview = useMentorRun((s) => s.stopReview)

  const sample = useSample()
  const desktop = !!getDesktop()
  const enabled = desktop && !!sample && !hidden
  const [goal, setGoal] = useState<Goal | undefined>(() =>
    desktop ? currentSettings().goal : undefined,
  )
  const [editingGoal, setEditingGoal] = useState(false)
  // 「还有 N 周」与「重新评估」按打开页面的时间计算；切换分区回来时重新取。
  const [now] = useState(() => new Date())

  const todayIso = today()
  const week = useMemo(() => weekRange(parseISO(todayIso)), [todayIso])
  const digest = useMemo(
    () => weekDigest(projects, sessions, notes, week),
    [projects, sessions, notes, week],
  )

  const latest = reviews[0]
  const shown = reviews.find((r) => r.id === viewId) ?? latest
  const running = run.phase !== 'idle'
  const recent = !!latest && now.getTime() - new Date(latest.createdAt).getTime() < RECENT_MS

  const subtitle = !enabled ? undefined : goal ? (
    <button
      type="button"
      onClick={() => setEditingGoal(true)}
      className="-mx-1 flex min-w-0 items-center gap-3 rounded-sm px-1 text-left hover:text-foreground focus-ring"
    >
      <span className="min-w-0 truncate" title={goal.text}>
        {goal.text}
      </span>
      <span className="shrink-0 tabular-nums">{goalCountdown(goal.deadline, now)}</span>
    </button>
  ) : (
    <button
      type="button"
      onClick={() => setEditingGoal(true)}
      className="-mx-1 rounded-sm px-1 text-accent-foreground hover:underline focus-ring"
    >
      设定申请目标
    </button>
  )

  const actions = enabled ? (
    <>
      {reviews.length > 1 && !running ? (
        <DropdownMenu>
          <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-hover hover:text-foreground focus-ring">
            之前的评估 <ChevronDown size={14} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {reviews.map((r) => (
              <DropdownMenuItem key={r.id} onSelect={() => view(r.id === latest?.id ? null : r.id)}>
                <span className="tabular-nums">{fmtTime(r.createdAt)}</span>
                {r.result.status ? (
                  <span className={cn('ml-auto pl-4', STATUS_TONE[r.result.status])}>
                    {r.result.status}
                  </span>
                ) : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {running ? (
        <Button variant="ghost" onClick={stopReview}>
          <Square /> 停止
        </Button>
      ) : (
        <Button
          variant="primary"
          disabled={!goal}
          onClick={() => {
            if (sample) void startReview(sample)
          }}
        >
          {recent ? '重新评估' : '开始评估'}
        </Button>
      )}
    </>
  ) : undefined

  return (
    <main className="mx-auto w-full max-w-[66rem] px-4 pb-24 pt-2 sm:px-6 lg:pt-4">
      <PageHeader
        icon={GraduationCap}
        tint="text-pink-11"
        title="博士申请"
        subtitle={subtitle}
        actions={actions}
      />

      {run.phase !== 'idle' ? (
        <section aria-label="进度" aria-live="polite" className="mt-8 grid gap-1 px-2 text-sm">
          {run.phase === 'gathering' ? (
            <p className="text-foreground">正在汇总过去 7 天的记录</p>
          ) : (
            <>
              <p className="flex items-baseline gap-3 text-foreground">
                Claude 正在阅读
                <span className="tabular-nums text-muted-foreground">已读 {run.reads} 项</span>
              </p>
              <ol className="grid gap-0.5 break-all text-muted-foreground">
                {run.recent.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ol>
            </>
          )}
        </section>
      ) : null}

      {reviewError ? (
        <section aria-label="错误" className="mt-8 grid gap-3">
          <p className="px-2 text-sm text-destructive">{reviewError.message}</p>
          {reviewError.raw !== undefined ? (
            <CollapsibleSection title="Claude 的原始回复">
              <pre className="whitespace-pre-wrap break-all font-mono text-sm leading-6 text-muted-foreground">
                {reviewError.raw}
              </pre>
            </CollapsibleSection>
          ) : null}
        </section>
      ) : null}

      {shown ? (
        <div className="mt-8">
          <ReviewView
            key={shown.id}
            review={shown}
            replyable={enabled && shown.id === latest?.id}
          />
        </div>
      ) : null}

      <WeekTable digest={digest} />

      {editingGoal ? (
        <GoalDialog goal={goal} onClose={() => setEditingGoal(false)} onSaved={setGoal} />
      ) : null}
    </main>
  )
}
