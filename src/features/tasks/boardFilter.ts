import { create } from 'zustand'
import { useStore } from '@/data/store'
import type { Priority } from '@/data/types'
import { useUi } from '@/data/ui'
import { today } from '@/lib/date'
import { buildBoard, NO_PROJECT, type BoardFilters } from './taskBoard'

const NONE: BoardFilters = { query: '', projectId: 'all', due: 'any' }

/** 首页的搜索与筛选。放在模块里，切换分区再回来时保留；不持久化。 */
export const useBoardFilter = create<BoardFilters>()(() => NONE)

export const setFilter = (patch: Partial<BoardFilters>): void => useBoardFilter.setState(patch)

/** 只按给出的条件筛选，其余清掉。 */
export const resetFilter = (patch: Partial<BoardFilters> = {}): void =>
  useBoardFilter.setState({ ...NONE, ...patch })

/** 新任务被当前筛选隐藏时清除筛选，保证建完就能看到。 */
export function revealTodos(ids: string[]): void {
  const { groups } = buildBoard(useStore.getState(), useBoardFilter.getState(), today())
  const shown = new Set(Object.values(groups).flatMap((items) => items.map((x) => x.todo.id)))
  if (!ids.every((id) => shown.has(id))) resetFilter()
}

/** 打开新建任务。默认加入首页正在筛选的项目，没有筛选时由对话框决定。 */
export function openNewTask(target: { group?: Priority | 'pending'; date?: string } = {}): void {
  const { projectId } = useBoardFilter.getState()
  const preferred =
    projectId === 'all' ? {} : { projectId: projectId === NO_PROJECT ? null : projectId }
  useUi.getState().open({ kind: 'new-todo', ...preferred, ...target })
}
