import { useDeferredValue, useEffect, useMemo, useRef } from 'react'
import { MagnifyingGlass, Microphone, Plus } from '@/ui/icons'
import { useToday } from '@/data/clock'
import { findTodo } from '@/data/selectors'
import { useStore } from '@/data/store'
import { useUi } from '@/data/ui'
import { ProjectList } from '@/features/projects/ProjectList'
import { openNewTask, resetFilter, setFilter, useBoardFilter } from '@/features/tasks/boardFilter'
import { GroupDot } from '@/features/tasks/GroupDot'
import {
  BOARD_GROUPS,
  boardGroup,
  buildBoard,
  groupPatch,
  type Board,
  type BoardGroup,
} from '@/features/tasks/taskBoard'
import { TaskRow } from '@/features/tasks/TaskRow'
import { t } from '@/i18n'
import { dayTitle } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { isBareShortcut, overlayIsOpen } from '@/lib/keyboard'
import { getDesktop } from '@/platform/desktop'
import { useSample } from '@/platform/sample'
import {
  Button,
  Empty,
  Flip,
  GlassButton,
  IconButton,
  Input,
  Page,
  Section,
  useDropZones,
} from '@/ui'
import { FilterChips, FilterMenu } from './FilterMenu'

const openCapture = () => useUi.getState().open({ kind: 'capture' })

/** 任务拖到另一个分组，改为该分组的优先级。 */
function regroup(todoId: string, group: string): void {
  const state = useStore.getState()
  const todo = findTodo(state, todoId)?.todo
  if (todo && boardGroup(todo) !== group) state.updateTodo(todoId, groupPatch(group as BoardGroup))
}

/** 首页：按优先级分组的任务，下面是项目列表。 */
export function Home() {
  const projects = useStore((s) => s.projects)
  const inbox = useStore((s) => s.inbox)
  const today = useToday()
  const filter = useBoardFilter()
  // 输入搜索时输入框先更新，列表随后。
  const query = useDeferredValue(filter.query)
  const { projectId, due } = filter
  const board = useMemo(
    () => buildBoard({ projects, inbox }, { query, projectId, due }, today),
    [projects, inbox, query, projectId, due, today],
  )
  // 分组里的任务与项目展开后的任务都可以拖到分组里。
  const drag = useDropZones('todo', regroup, { vertical: true })
  const dragging = drag.dragging !== null
  // 识别语音要运行本机程序，整理要调用 Claude，两样都有时才显示。
  const canCapture = useSample() !== null && getDesktop() !== null
  const search = useRef<HTMLInputElement>(null)
  useHomeShortcuts(canCapture, () => search.current?.focus())

  const filtered = !!query.trim() || projectId !== 'all' || due !== 'any'
  const blank = !projects.length && !inbox.length

  return (
    <Page
      title={t('nav.dashboard')}
      meta={<Meta today={today} board={board} />}
      actions={
        blank ? null : (
          <>
            <label className="search">
              <MagnifyingGlass aria-hidden />
              <Input
                ref={search}
                type="search"
                value={filter.query}
                onChange={(e) => setFilter({ query: e.target.value })}
                placeholder={t('task.search')}
                aria-label={t('task.search')}
                aria-keyshortcuts="/"
              />
            </label>
            <FilterMenu />
          </>
        )
      }
      dock={
        <>
          {canCapture ? (
            <GlassButton label={t('task.voice')} shortcut="V" accent onClick={openCapture}>
              <Microphone aria-hidden />
            </GlassButton>
          ) : null}
          <GlassButton label={t('task.new')} shortcut="N" onClick={() => openNewTask()}>
            <Plus aria-hidden />
          </GlassButton>
        </>
      }
    >
      <Flip still={`${query} ${projectId} ${due}`} onPointerDown={drag.onPointerDown}>
        {filtered ? <FilterChips /> : null}
        {board.shown || dragging ? (
          <div className="task-grid gap-y-6 pt-2">
            {BOARD_GROUPS.map((group) => {
              const items = board.groups[group]
              if (!items.length && !dragging) return null
              const name = t(`task.group.${group}`)
              return (
                <Section
                  key={group}
                  id={`group-${group}`}
                  title={name}
                  count={items.length}
                  mark={<GroupDot group={group} />}
                  className={cn('task-group rounded-xl', drag.over === group && 'drop-target')}
                  contentClassName="task-list min-h-10 pt-1"
                  data-zone={group}
                  data-flip={`group-${group}`}
                  actions={
                    <IconButton
                      label={t('task.new')}
                      className="reveal"
                      onClick={() => openNewTask({ group })}
                    >
                      <Plus aria-hidden />
                    </IconButton>
                  }
                >
                  <ul className="contents">
                    {items.map(({ todo, project }) => (
                      <TaskRow
                        key={todo.id}
                        todo={todo}
                        project={project}
                        today={today}
                        draggable
                      />
                    ))}
                  </ul>
                </Section>
              )
            })}
          </div>
        ) : blank ? null : (
          <Empty title={filtered ? t('task.noMatch') : t('task.allDone')}>
            {filtered ? (
              <Button onClick={() => resetFilter()}>{t('task.clearFilter')}</Button>
            ) : null}
          </Empty>
        )}
        <ProjectList className="mt-10" />
      </Flip>
    </Page>
  )
}

function Meta({ today, board }: { today: string; board: Board }) {
  return (
    <>
      <span>{dayTitle(today)}</span>
      {board.overdue ? (
        <button
          type="button"
          onClick={() => resetFilter({ due: 'overdue' })}
          className="touch-target rounded-xs text-destructive hover:underline"
        >
          {t('task.overdue', { count: board.overdue })}
        </button>
      ) : null}
      {board.dueToday ? (
        <button
          type="button"
          onClick={() => resetFilter({ due: 'today' })}
          className="touch-target rounded-xs text-today hover:underline"
        >
          {t('task.dueToday', { count: board.dueToday })}
        </button>
      ) : null}
    </>
  )
}

/** N 新建任务，V 语音添加，/ 聚焦搜索。 */
function useHomeShortcuts(canCapture: boolean, focusSearch: () => void): void {
  const latest = useRef(focusSearch)
  useEffect(() => {
    latest.current = focusSearch
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isBareShortcut(e, overlayIsOpen(document))) return
      const key = e.key.toLowerCase()
      const action =
        key === 'n'
          ? () => openNewTask()
          : key === 'v' && canCapture
            ? openCapture
            : key === '/'
              ? latest.current
              : null
      if (!action) return
      e.preventDefault()
      action()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canCapture])
}
