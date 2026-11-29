import { useShallow } from 'zustand/react/shallow'
import { useStore } from '@/data/store'
import type { Project } from './types'

/**
 * 进行中（未归档）的项目，保持原有顺序。用 useShallow 比较：项目没有变化时返回上一次的数组，
 * 依赖它的 useMemo 与子组件不会重新计算。
 */
export function useActiveProjects(): Project[] {
  return useStore(useShallow((s) => s.projects.filter((p) => !p.archived)))
}
