import type { ComponentType } from 'react'
import { create } from 'zustand'

type Overlays = typeof import('./overlay-hosts')

/** 载入后由 UiHosts 渲染，挂载完成时调用 onMount。 */
export const useOverlayHosts = create<{ Hosts: ComponentType | null; onMount: () => void }>()(
  () => ({ Hosts: null, onMount: () => undefined }),
)

let loading: Promise<Overlays> | null = null

/**
 * 菜单、月历、确认与通知的实现。首屏用不到，空闲时载入，载入并挂载后完成。
 * 失败（断网）时抛给调用方，下次调用重新载入。
 */
export function overlays(): Promise<Overlays> {
  loading ??= import('./overlay-hosts').then(
    (module) =>
      new Promise<Overlays>((resolve) => {
        useOverlayHosts.setState({ Hosts: module.OverlayHosts, onMount: () => resolve(module) })
      }),
    (err: unknown) => {
      loading = null
      throw err
    },
  )
  return loading
}
