import { getDesktop } from './desktop'

/**
 * 运行本机程序：`desktop.childProcess.spawn(程序, 参数数组)`，不经过 shell，参数里的路径不会被当作命令。
 * 同时运行的子进程不超过 RUN_CONCURRENCY 个（Artifact 共有 32 个子进程名额，其余功能也要用）。
 * 超时、中止时结束子进程并报错；输出超过上限时结束子进程，返回已读到的部分并标记 truncated。
 */
export interface RunOptions {
  cwd?: string
  timeoutMs: number
  /** stdout 的上限，按 UTF-8 字节计。 */
  maxBytes: number
  signal?: AbortSignal
}

export interface RunResult {
  stdout: string
  stderr: string
  code: number | null
  truncated: boolean
}

export const RUN_CONCURRENCY = 4

let running = 0
const waiting: (() => void)[] = []

async function acquire(signal?: AbortSignal): Promise<void> {
  if (running < RUN_CONCURRENCY) {
    running++
    return
  }
  await new Promise<void>((resolve, reject) => {
    const go = () => {
      signal?.removeEventListener('abort', onAbort)
      running++
      resolve()
    }
    const onAbort = () => {
      const i = waiting.indexOf(go)
      if (i !== -1) waiting.splice(i, 1)
      reject(new Error('已停止'))
    }
    waiting.push(go)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function release(): void {
  running--
  waiting.shift()?.()
}

const encoder = new TextEncoder()

/** 按 UTF-8 字节截取字符串的开头，不切断多字节字符。 */
function headBytes(text: string, maxBytes: number): string {
  if (encoder.encode(text).length <= maxBytes) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (encoder.encode(text.slice(0, mid)).length <= maxBytes) lo = mid
    else hi = mid - 1
  }
  return text.slice(0, lo)
}

const programName = (file: string) => file.split('/').pop() ?? file

export async function runCommand(
  file: string,
  args: string[],
  opts: RunOptions,
): Promise<RunResult> {
  const desktop = getDesktop()
  if (!desktop) throw new Error('只有桌面版可以运行本机程序')
  if (opts.signal?.aborted) throw new Error('已停止')
  await acquire(opts.signal)
  try {
    return await new Promise<RunResult>((resolve, reject) => {
      const child = desktop.childProcess.spawn(file, args, opts.cwd ? { cwd: opts.cwd } : undefined)
      let stdout = ''
      let bytes = 0
      let stderr = ''
      let truncated = false
      let settled = false
      const finish = (fn: () => void) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        opts.signal?.removeEventListener('abort', onAbort)
        fn()
      }
      // kill 失败（进程已经结束）时没有要处理的，结果由 close 或下面的 reject 决定。
      const kill = () => void child.kill('SIGKILL').catch(() => undefined)
      // 先定下结果再结束子进程：结束后到达的 close 不再改变结果。
      const timer = setTimeout(() => {
        finish(() =>
          reject(
            new Error(`${programName(file)} 超过 ${Math.round(opts.timeoutMs / 1000)} 秒没有结束`),
          ),
        )
        kill()
      }, opts.timeoutMs)
      const onAbort = () => {
        finish(() => reject(new Error('已停止')))
        kill()
      }
      opts.signal?.addEventListener('abort', onAbort, { once: true })
      if (opts.signal?.aborted) onAbort()

      child.stdout.on('data', (chunk) => {
        if (truncated) return
        const size = encoder.encode(chunk).length
        if (bytes + size > opts.maxBytes) {
          stdout += headBytes(chunk, opts.maxBytes - bytes)
          truncated = true
          finish(() => resolve({ stdout, stderr, code: null, truncated }))
          kill()
          return
        }
        stdout += chunk
        bytes += size
      })
      child.stderr.on('data', (chunk) => {
        if (stderr.length < 4000) stderr += chunk
      })
      child.on('error', (err) => finish(() => reject(err)))
      child.on('close', (code) => finish(() => resolve({ stdout, stderr, code, truncated })))
    })
  } finally {
    release()
  }
}
