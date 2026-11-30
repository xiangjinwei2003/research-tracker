import { useEffect, useMemo, useRef, useState } from 'react'
import { format } from 'date-fns'
import { zhCN } from 'date-fns/locale'
import { CircleCheck, Plus, Search } from 'lucide-react'
import { useStore } from '@/data/store'
import { useActiveProjects } from '@/data/useActiveProjects'
import { parse, today } from '@/shared/lib/date'
import {
  BOARD_GROUPS,
  boardGroup,
  buildBoard,
  type BoardFilters,
  type BoardGroup,
  type DueFilter,
} from './taskBoard'
import { isBareShortcut, overlayIsOpen } from '@/shared/lib/keyboard'
import { cn } from '@/shared/lib/cn'
import { IconButton } from '@/shared/components/IconButton'
import { Hint } from '@/shared/components/Hint'
import { TaskRow } from './TaskRow'
import { NewTaskDialog, type NewTaskTarget } from './NewTaskDialog'
import { Dashboard } from '@/features/projects/Dashboard'
import { PageHeader } from '@/shared/components/PageHeader'
import { Button } from '@/shared/ui/button'
import { SectionHeader } from '@/shared/components/SectionHeader'
import { Input } from '@/shared/ui/input'
import { BoardFilterMenu } from './BoardFilterMenu'
import { FilterChip } from './FilterChip'
import { BoardEmpty } from './BoardEmpty'
import { useBoardDrag } from './useBoardDrag'
import { groupMeta, dueLabelText } from './boardMeta'

export function Board() {
  const projects = useStore((s) => s.projects)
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
    projectId === 'all' || activeProjects.some((p) => p.id === projectId) ? projectId : 'all'
  const now = today()
  const filters: BoardFilters = useMemo(
    () => ({ today: now, query, projectId: effectiveProjectId, due }),
    [now, query, effectiveProjectId, due],
  )
  const result = useMemo(() => buildBoard(projects, filters), [projects, filters])
  // 标题下的摘要按全部未完成任务统计，不受筛选影响。
  const totals = useMemo(
    () => buildBoard(projects, { today: now, query: '', projectId: 'all', due: 'any' }).stats,
    [projects, now],
  )
  const filtered = !!query.trim() || effectiveProjectId !== 'all' || due !== 'any'
  const filterCount = (effectiveProjectId !== 'all' ? 1 : 0) + (due !== 'any' ? 1 : 0)
  const sections = BOARD_GROUPS.map((group) => ({
    group,
    items: result.items.filter((x) => boardGroup(x.todo) === group),
  }))
  const projectName = activeProjects.find((p) => p.id === effectiveProjectId)?.title || '未命名项目'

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
  const openTaskDialog = (group: BoardGroup = 'pending') =>
    setNewTask({
      group,
      projectId: effectiveProjectId === 'all' ? undefined : effectiveProjectId,
    })
  /** 新任务被当前筛选隐藏时清除筛选，保证建完就能看到；看得到就不动筛选。 */
  const revealCreated = (createdProjectId: string, todoId: string) => {
    const visible = buildBoard(useStore.getState().projects, filters).items.some(
      (x) => x.project.id === createdProjectId && x.todo.id === todoId,
    )
    if (visible) return
    clearFilters()
  }
  // N 新建任务，/ 聚焦搜索。
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isBareShortcut(e, overlayIsOpen(document))) return
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        setNewTask({
          group: 'pending',
          projectId: effectiveProjectId === 'all' ? undefined : effectiveProjectId,
        })
      } else if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [effectiveProjectId])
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
      className="pb-24"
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
            activeProjects.length ? (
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
                <Hint label="新建任务" shortcut="N">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openTaskDialog()}
                    className="ml-1 max-sm:w-8 max-sm:px-0"
                    aria-label="新建任务"
                    aria-keyshortcuts="N"
                  >
                    <Plus />
                    <span className="max-sm:hidden">新建任务</span>
                  </Button>
                </Hint>
              </>
            ) : undefined
          }
        />

        {activeProjects.length ? (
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
              <div className="mt-6 space-y-6">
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
                        'rounded-xl transition-[background-color,box-shadow]',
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
                        <ul className="mt-0.5">
                          {items.map((item) => {
                            const key = `${item.project.id}:${item.todo.id}`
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
                                    projectId: item.project.id,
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
      <NewTaskDialog target={newTask} onClose={() => setNewTask(null)} onCreated={revealCreated} />
    </main>
  )
}
