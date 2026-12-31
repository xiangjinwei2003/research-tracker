/**
 * 异步流程的运行控制：同一时间只有最新的一次可以写回结果。
 * 开始新的一次或停止时，上一次的 signal 中止，它之后到达的结果由 `current` 判断后丢弃。
 */
export interface Run {
  signal: AbortSignal
  /** 这一次仍是最新的一次，且没有被停止。 */
  current: () => boolean
}

export interface Runner {
  start: () => Run
  /** 停止当前这一次。没有正在进行的流程时不做任何事。 */
  stop: () => void
}

export function createRunner(): Runner {
  let active: AbortController | null = null
  return {
    start: () => {
      active?.abort()
      const own = new AbortController()
      active = own
      return { signal: own.signal, current: () => active === own && !own.signal.aborted }
    },
    stop: () => {
      active?.abort()
      active = null
    },
  }
}
