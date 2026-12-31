import { useSyncExternalStore } from 'react'

/**
 * 窗口的三种尺寸，决定导航与弹窗的形态。断点与 ui/tokens.css 的 --breakpoint-md、--breakpoint-wide 一致。
 * 页面内部的排布按容器宽度（@container）变化，不用这里的值。
 */
export type SizeClass = 'compact' | 'medium' | 'expanded'

export const MEDIUM_MIN = 768
export const EXPANDED_MIN = 1100

const queries =
  typeof matchMedia === 'undefined'
    ? null
    : {
        medium: matchMedia(`(min-width: ${MEDIUM_MIN}px)`),
        expanded: matchMedia(`(min-width: ${EXPANDED_MIN}px)`),
      }

export function sizeClass(): SizeClass {
  if (!queries || queries.expanded.matches) return 'expanded'
  return queries.medium.matches ? 'medium' : 'compact'
}

function subscribe(fn: () => void): () => void {
  if (!queries) return () => undefined
  const { medium, expanded } = queries
  medium.addEventListener('change', fn)
  expanded.addEventListener('change', fn)
  return () => {
    medium.removeEventListener('change', fn)
    expanded.removeEventListener('change', fn)
  }
}

export function useSizeClass(): SizeClass {
  return useSyncExternalStore(subscribe, sizeClass, sizeClass)
}
