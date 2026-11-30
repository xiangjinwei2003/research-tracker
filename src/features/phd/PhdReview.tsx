import { useEffect, useMemo, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ChevronDown, GraduationCap, Square } from 'lucide-react'
import { useStore } from '@/data/store'
import { uid } from '@/shared/lib/id'
import { today } from '@/shared/lib/date'
import {
  buildAnalysisInput,
  dueDigest,
  extractJson,
  notesDigest,
  parseAnalysis,
  weekDigest,
  weekRange,
} from './planAnalysis'
import { sampleErrorMessage } from '@/features/prompts/promptDraft'
import { folderName } from '@/platform/claudeLink'
import type { AnalysisRecord } from '@/data/types'
import { getDesktop } from '@/platform/desktop'
import { useSample } from '@/platform/sample'
import { expandHome } from '@/platform/folders'
import { PLAN_STATE_FILE, isPlanDir, readPlanSources, readProjectCommits } from './planSources'
import { readSettings, updateSettings } from '@/platform/settings'
import { PageHeader } from '@/shared/components/PageHeader'
import { Button } from '@/shared/ui/button'
import { FolderField } from '@/features/projects/FolderField'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'
import { fmtTime, weekLabel } from './formatters'
import { WeekTable } from './WeekTable'
import { AnalysisView } from './AnalysisView'

/**
 * 博士申请：本周各项目的专注、完成和笔记（不用 AI，随时可看），
 * 以及由内置的 Claude 结合申请计划目录、项目提交记录与本应用数据写的点评和建议（只在桌面版）。
 * 点评保存在数据里，之前的可以回看，不再花额度。
 */
export function PhdReview() {
  const projects = useStore((s) => s.projects)
  const sessions = useStore((s) => s.sessions)
  const notes = useStore((s) => s.notes)
  const analyses = useStore((s) => s.analyses)
  const addAnalysis = useStore((s) => s.addAnalysis)

  const todayIso = today()
  const week = useMemo(() => weekRange(parseISO(todayIso)), [todayIso])
  const digest = useMemo(
    () => weekDigest(projects, sessions, notes, week),
    [projects, sessions, notes, week],
  )
  const weekKey = format(week.start, 'yyyy-MM-dd')

  const [phase, setPhase] = useState<'idle' | 'reading' | 'thinking'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [viewId, setViewId] = useState<string | null>(null)
  const [hidden, setHidden] = useState(false)
  /** undefined：还在读取设置；null：没有设置。 */
  const [planDir, setPlanDir] = useState<string | null | undefined>(undefined)
  const [editingDir, setEditingDir] = useState(false)
  const [dirDraft, setDirDraft] = useState('')
  const ctl = useRef<AbortController | null>(null)
  const sampleFn = useSample()
  const enabled = !!getDesktop() && !!sampleFn && !hidden

  useEffect(() => () => ctl.current?.abort(), [])
  useEffect(() => {
    if (!getDesktop()) return
    let alive = true
    readSettings().then(
      (s) => {
        if (alive) setPlanDir(s.planDir ?? null)
      },
      (err) => {
        if (!alive) return
        setPlanDir(null)
        setError(err instanceof Error ? err.message : String(err))
      },
    )
    return () => {
      alive = false
    }
  }, [])

  const shown = analyses.find((a) => a.id === viewId) ?? analyses[0]
  const choosing = enabled && (planDir === null || editingDir)
  const busy = phase !== 'idle'

  const saveDir = async () => {
    setError(null)
    try {
      const dir = await expandHome(dirDraft)
      if (!dir) throw new Error('先选择或填写申请计划所在的目录')
      if (!(await isPlanDir(dir))) throw new Error(`这个目录里没有 ${PLAN_STATE_FILE}`)
      await updateSettings({ planDir: dir })
      setPlanDir(dir)
      setEditingDir(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const run = async () => {
    const sample = sampleFn
    if (!planDir || !sample) return
    const controller = new AbortController()
    ctl.current = controller
    setError(null)
    setPhase('reading')
    try {
      const now = new Date()
      const range = weekRange(now)
      const st = useStore.getState()
      const current = weekDigest(st.projects, st.sessions, st.notes, range)
      const [sources, commits] = await Promise.all([
        readPlanSources(planDir),
        readProjectCommits(current.projects, range.start),
      ])
      if (controller.signal.aborted) return
      const input = buildAnalysisInput({
        ...sources,
        week: range,
        now,
        digest: current,
        commits,
        due: dueDigest(st.projects, now),
        notes: notesDigest(st.notes, range.start, range.end),
      })
      setPhase('thinking')
      const answer = await sample(input, {
        modelTier: 'default',
        cache: false,
        signal: controller.signal,
      })
      const result = parseAnalysis(extractJson(answer.text))
      const record: AnalysisRecord = {
        id: uid(),
        createdAt: now.toISOString(),
        weekStart: format(range.start, 'yyyy-MM-dd'),
        tier: answer.modelTierApplied,
        sources: {
          review: sources.review?.name ?? null,
          scan: sources.scan.ok ? 'ok' : 'failed',
          ...(sources.scan.ok ? {} : { scanNote: sources.scan.reason }),
          commits: Object.values(commits).filter((c) => c.ok).length,
        },
        result,
      }
      addAnalysis(record)
      setViewId(record.id)
    } catch (err) {
      const { code, reason } = (err ?? {}) as { code?: string; reason?: string }
      if (code === 'cancelled') return
      if (code) {
        const shownError = sampleErrorMessage(code, reason)
        setError(shownError.message)
        if (shownError.hide) setHidden(true)
      } else {
        setError(err instanceof Error ? err.message : String(err))
      }
    } finally {
      if (ctl.current === controller) ctl.current = null
      setPhase('idle')
    }
  }

  return (
    <main className="mx-auto w-full max-w-[66rem] px-4 pb-24 pt-2 sm:px-6 lg:pt-4">
      <PageHeader
        icon={GraduationCap}
        tint="text-pink-11"
        title="博士申请"
        subtitle={<span className="tabular-nums">{weekLabel(week.start)}</span>}
        actions={
          enabled ? (
            <>
              {analyses.length > 1 && !busy ? (
                <DropdownMenu>
                  <DropdownMenuTrigger className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-hover hover:text-foreground focus-ring">
                    之前的点评 <ChevronDown size={14} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {analyses.map((a) => (
                      <DropdownMenuItem key={a.id} onSelect={() => setViewId(a.id)}>
                        {fmtTime(a.createdAt)}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
              {busy ? (
                <Button variant="ghost" onClick={() => ctl.current?.abort()}>
                  <Square /> 停止
                </Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={!planDir || choosing}
                  onClick={() => void run()}
                >
                  {analyses[0]?.weekStart === weekKey ? '重新生成点评' : '生成本周点评'}
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      <WeekTable digest={digest} />

      {enabled ? (
        <section aria-label="点评" className="mt-12">
          {choosing ? (
            <div className="grid max-w-xl gap-2 px-2">
              <label htmlFor="plan-dir" className="text-sm text-foreground">
                申请计划目录
              </label>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <FolderField id="plan-dir" value={dirDraft} onChange={setDirDraft} />
                </div>
                <Button variant="primary" onClick={() => void saveDir()}>
                  保存
                </Button>
                {editingDir ? (
                  <Button variant="ghost" onClick={() => setEditingDir(false)}>
                    取消
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
          {busy ? (
            <p className="px-2 text-sm text-muted-foreground">
              {phase === 'reading' ? '正在读取申请计划、项目提交记录和改动扫描' : '正在生成点评'}
            </p>
          ) : null}
          {error ? <p className="mt-2 px-2 text-sm text-destructive">{error}</p> : null}
          {shown && !busy && !choosing ? (
            <AnalysisView record={shown} current={shown.weekStart === weekKey} digest={digest} />
          ) : null}
          {planDir && !choosing && !busy ? (
            <p className="mt-6 flex items-center gap-2 px-2 text-sm text-muted-foreground">
              申请计划目录：{folderName(planDir)}
              <button
                type="button"
                onClick={() => {
                  setDirDraft(planDir)
                  setEditingDir(true)
                }}
                className="rounded-sm text-accent-foreground hover:underline focus-ring"
              >
                更改
              </button>
            </p>
          ) : null}
        </section>
      ) : null}
    </main>
  )
}
