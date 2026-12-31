import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CircleCheck, Mic, Plus, Search } from 'lucide-react'
import { useStore } from '@/data/store'
import { useActiveProjects } from '@/data/useActiveProjects'
import { parse, today } from '@/shared/lib/date'
import {
  BOARD_GROUPS,
  boardGroup,
  buildBoard,
  NO_PROJECT,
  type BoardFilters,
  type BoardGroup,
  type DueFilter,
} from './taskBoard'
import { isBareShortcut, overlayIsOpen } from '@/shared/lib/keyboard'
import { cn } from '@/shared/lib/cn'
import { IconButton } from '@/shared/components/IconButton'
import { GlassButton } from '@/shared/components/GlassButton'
import { TaskRow } from './TaskRow'
import { NewTaskDialog, type NewTaskTarget } from './NewTaskDialog'
import { useSample } from '@/platform/sample'
import { getDesktop } from '@/platform/desktop'
import { useVoiceCapture } from '@/features/capture/useVoiceCapture'
import { VoiceCaptureDialog } from '@/features/capture/VoiceCaptureDialog'
import { Dashboard } from '@/features/projects/Dashboard'
import { PageHeader } from '@/shared/components/PageHeader'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { Input } from '@/shared/ui/input'
import { BoardFilterMenu } from './BoardFilterMenu'
import { FilterChip } from './FilterChip'
import { BoardEmpty } from './BoardEmpty'
import { useBoardDrag } from './useBoardDrag'
import { groupMeta, dueLabelText } from './boardMeta'

export function Board() {
  const projects = useStore((s) => s.projects)
  const inbox = useStore((s) => s.inbox)
  const [query, setQuery] = useState('')
  const [projectId, setProjectId] = useState('all')
  const [due, setDue] = useState<DueFilter>('any')
  const [newTask, setNewTask] = useState<NewTaskTarget | null>(null)
  const {
    overCol,
    setOverCol,
    draggingKey,
    setDraggingKey,
    dragActive,
    setDragActive,
    dragRef,
    endDrag,
    handleDrop,
  } = useBoardDrag()
  const activeProjects = useActiveProjects()
  const effectiveProjectId =
    projectId === 'all' ||
    projectId === NO_PROJECT ||
    activeProjects.some((p) => p.id === projectId)
      ? projectId
      : 'all'
  const now = today()
  const filters: BoardFilters = useMemo(
    () => ({ today: now, query, projectId: effectiveProjectId, due }),
    [now, query, effectiveProjectId, due],
  )
  const result = useMemo(() => buildBoard({ projects, inbox }, filters), [projects, inbox, filters])
  // 标题下的摘要按全部未完成任务统计，不受筛选影响。
  const totals = useMemo(
    () =>
      buildBoard({ projects, inbox }, { today: now, query: '', projectId: 'all', due: 'any' })
        .stats,
    [projects, inbox, now],
  )
  const filtered = !!query.trim() || effectiveProjectId !== 'all' || due !== 'any'
  const filterCount = (effectiveProjectId !== 'all' ? 1 : 0) + (due !== 'any' ? 1 : 0)
  const sections = BOARD_GROUPS.map((group) => ({
    group,
    items: result.items.filter((x) => boardGroup(x.todo) === group),
  }))
  const projectName =
    effectiveProjectId === NO_PROJECT
      ? '未加入项目'
      : activeProjects.find((p) => p.id === effectiveProjectId)?.title || '未命名项目'

  const clearFilters = () => {
    setQuery('')
    setProjectId('all')
    setDue('any')
  }
  /** 标题下的逾期、今天到期统计按全部任务算，点击时清掉其他条件，只按日期看。 */
  const showOnly = (next: DueFilter) => {
    clearFilters()
    setDue(next)
  }
  /** 新建任务默认加入当前筛选的项目，没有筛选时由弹窗决定。 */
  const newTaskProject =
    effectiveProjectId === 'all'
      ? undefined
      : effectiveProjectId === NO_PROJECT
        ? null
        : effectiveProjectId
  const openTaskDialog = (group: BoardGroup = 'pending') =>
    setNewTask({ group, projectId: newTaskProject })
  /** 新任务被当前筛选隐藏时清除筛选，保证建完就能看到；看得到就不动筛选。 */
  const revealCreated = (todoIds: string[]) => {
    const shown = new Set(buildBoard(useStore.getState(), filters).items.map((x) => x.todo.id))
    const visible = todoIds.every((id) => shown.has(id))
    if (visible) return
    clearFilters()
  }
  // 识别语音要运行本机程序，整理要调用 Claude，两样都有时才显示。
  const canCapture = useSample() !== null && getDesktop() !== null
  const capture = useVoiceCapture(revealCreated)
  const openCapture = useEffectEvent(capture.open)
  // N 新建任务，V 语音添加，/ 聚焦搜索。
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isBareShortcut(e, overlayIsOpen(document))) return
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        setNewTask({ group: 'pending', projectId: newTaskProject })
      } else if (canCapture && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault()
        openCapture()
      } else if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [newTaskProject, canCapture])
  const todayDate = parse(now) ?? new Date()
  const dateLine = (
    <>
      <span>{format(todayDate, 'M月d日 EEE', { locale: zhCN })}</span>
      {totals.overdue ? (
        <button
          type="button"
          onClick={() => showOnly('overdue')}
          className="rounded-sm text-destructive hover:underline focus-ring"
        >
          {totals.overdue} 项逾期
        </button>
      ) : null}
      {totals.dueToday ? (
        <button
          type="button"
          onClick={() => showOnly(now)}
          className="rounded-sm text-today hover:underline focus-ring"
        >
          {totals.dueToday} 项今天到期
        </button>
      ) : null}
    </>
  )

  return (
    <main
      className="pb-6"
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('application/x-rt-todo')) setDragActive(true)
      }}
      onDrop={() => setDragActive(false)}
    >
      <div className="mx-auto w-full max-w-[66rem] px-4 pt-2 sm:px-6 lg:pt-4">
        <PageHeader
          icon={CircleCheck}
          tint="text-ring"
          title="任务"
          subtitle={dateLine}
          actions={
            <>
              <label className="relative flex h-8 min-w-0 items-center">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-2.5 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  ref={searchRef}
                  variant="quiet"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索"
                  aria-label="搜索任务或项目"
                  aria-keyshortcuts="/"
                  className="w-40 pl-8 pr-2 max-sm:w-24"
                />
              </label>
              <BoardFilterMenu
                due={due}
                onDueChange={setDue}
                projectId={effectiveProjectId}
                onProjectChange={setProjectId}
                projects={activeProjects}
                count={filterCount}
              />
            </>
          }
        />

        {activeProjects.length || inbox.length ? (
          <>
            {filtered ? (
              <div className="mt-4 flex flex-wrap items-center gap-1.5 text-sm">
                {query.trim() ? (
                  <FilterChip label={`搜索「${query.trim()}」`} onClear={() => setQuery('')} />
                ) : null}
                {effectiveProjectId !== 'all' ? (
                  <FilterChip label={projectName} onClear={() => setProjectId('all')} />
                ) : null}
                {due !== 'any' ? (
                  <FilterChip label={dueLabelText(due)} onClear={() => setDue('any')} />
                ) : null}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="ml-1 rounded-sm px-1 text-muted-foreground hover:text-foreground focus-ring"
                >
                  清除筛选
                </button>
              </div>
            ) : null}

            {result.items.length || dragActive ? (
              // 任务行的列：勾选框、项目、标题与备注、操作、日期；窄窗口没有日期列。
              // 列宽在这里统一决定，分组、列表与任务行都用 subgrid 继承。
              <div className="mt-6 grid grid-cols-[auto_fit-content(4rem)_minmax(0,1fr)_auto] gap-x-2.5 gap-y-6 @2xl/pane:grid-cols-[auto_fit-content(9rem)_minmax(0,1fr)_auto_auto] @2xl/pane:gap-x-3.5">
                {sections.map(({ group, items }) => {
                  if (!items.length && !dragActive) return null
                  const meta = groupMeta(group)
                  return (
                    <section
                      key={group}
                      onDragOver={(e) => {
                        e.preventDefault()
                        e.dataTransfer.dropEffect = 'move'
                        setOverCol(group)
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOverCol(null)
                      }}
                      onDrop={(e) => handleDrop(group, e)}
                      className={cn(
                        'col-span-full grid grid-cols-subgrid rounded-xl transition-[background-color,box-shadow] *:col-span-full',
                        overCol === group && 'drop-target',
                      )}
                      aria-label={`${meta.label}（${items.length} 项）`}
                    >
                      <SectionHeader
                        title={meta.label}
                        count={items.length}
                        leading={
                          <span aria-hidden className={cn('size-2.5 rounded-full', meta.dot)} />
                        }
                        actions={
                          <IconButton
                            label={`新建${meta.label}任务`}
                            className="reveal"
                            onClick={() => openTaskDialog(group)}
                          >
                            <Plus size={16} />
                          </IconButton>
                        }
                      />
                      {items.length ? (
                        <ul className="mt-0.5 grid grid-cols-subgrid">
                          {items.map((item) => {
                            const key = item.todo.id
                            return (
                              <TaskRow
                                key={key}
                                project={item.project}
                                todo={item.todo}
                                today={now}
                                dragging={draggingKey === key}
                                onDragStart={(e) => {
                                  dragRef.current = { todoId: item.todo.id, from: group }
                                  setDraggingKey(key)
                                  setDragActive(true)
                                  const payload = JSON.stringify({
                                    projectId: item.project?.id ?? NO_PROJECT,
                                    todoId: item.todo.id,
                                  })
                                  e.dataTransfer.effectAllowed = 'move'
                                  e.dataTransfer.setData('application/x-rt-todo', payload)
                                  e.dataTransfer.setData('text/plain', payload)
                                }}
                                onDragEnd={endDrag}
                              />
                            )
                          })}
                        </ul>
                      ) : (
                        <p className="px-2 py-3 text-sm text-muted-foreground">
                          {group === 'pending' ? '拖到这里放回待分配' : `拖到这里设为${meta.label}`}
                        </p>
                      )}
                    </section>
                  )
                })}
              </div>
            ) : (
              <BoardEmpty
                filtered={filtered}
                onClear={clearFilters}
                onNew={() => openTaskDialog()}
              />
            )}
          </>
        ) : (
          <p className="mt-10 text-sm text-muted-foreground">还没有项目</p>
        )}
      </div>
      <div className="mx-auto mt-12 w-full max-w-[66rem] px-4 sm:px-6">
        <Dashboard showArchived={false} draggableTodos collapsible={activeProjects.length > 0} />
      </div>
      {/* 一直停在主区底部正中；滚动到底时排在内容之后，不遮住最后一行。 */}
      <div className="pointer-events-none sticky bottom-6 z-20 mt-auto flex justify-center gap-4 pt-12 *:pointer-events-auto">
        {canCapture ? (
          <GlassButton
            label="语音添加任务"
            shortcut="V"
            aria-keyshortcuts="V"
            accent
            onClick={capture.open}
          >
            <Mic />
          </GlassButton>
        ) : null}
        <GlassButton
          label="新建任务"
          shortcut="N"
          aria-keyshortcuts="N"
          onClick={() => openTaskDialog()}
        >
          <Plus />
        </GlassButton>
      </div>
      <VoiceCaptureDialog capture={capture} />
      <NewTaskDialog
        target={newTask}
        onClose={() => setNewTask(null)}
        onCreated={(id) => revealCreated([id])}
      />
    </main>
  )
}
