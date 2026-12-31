import { useEffect } from 'react'
import { GlassFilter } from './button'
import { HintHost } from './hint'
import { useOverlayHosts } from './overlays'

/** 全局各一份的元素：弹层、悬停提示、玻璃滤镜。在根部放一次。 */
export function UiHosts() {
  const { Hosts, onMount } = useOverlayHosts()
  useEffect(() => {
    if (Hosts) onMount()
  }, [Hosts, onMount])
  return (
    <>
      {Hosts ? <Hosts /> : null}
      <HintHost />
      <GlassFilter />
    </>
  )
}
