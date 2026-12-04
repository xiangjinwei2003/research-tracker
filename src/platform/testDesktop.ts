/**
 * 测试用的桌面接口替身：内存里的目录树（含符号链接）与可编排的子进程。
 * 只实现工作区读取用到的部分：fs 的 readFile、readdir、stat、lstat、exists、realpath，os.homedir，childProcess.spawn。
 */

export interface SpawnCall {
  file: string
  args: string[]
  cwd?: string
}

/** 'hang'：不结束，直到被 kill。 */
export type SpawnReply =
  { stdout?: string | string[]; stderr?: string; code?: number | null } | Error | 'hang'

type Listener = (...args: never[]) => void

export class TestDesktop {
  home = '/Users/me'
  files = new Map<string, { text: string; mtimeMs: number }>()
  dirs = new Set<string>(['/'])
  links = new Map<string, string>()
  spawns: SpawnCall[] = []
  /** 每次 spawn 的结果；默认没有输出，退出码 0。 */
  onSpawn: (call: SpawnCall) => SpawnReply = () => ({})

  private parents(path: string) {
    const parts = path.split('/').filter(Boolean)
    for (let i = 1; i < parts.length; i++) this.dirs.add(`/${parts.slice(0, i).join('/')}`)
  }

  file(path: string, text: string, mtimeMs = 0): this {
    this.parents(path)
    this.files.set(path, { text, mtimeMs })
    return this
  }

  dir(path: string): this {
    this.parents(path)
    this.dirs.add(path)
    return this
  }

  link(path: string, target: string): this {
    this.parents(path)
    this.links.set(path, target)
    return this
  }

  /** 展开 ~，逐级解析符号链接与 . 和 ..。 */
  resolve(path: string): string {
    const full = path === '~' ? this.home : path.startsWith('~/') ? this.home + path.slice(1) : path
    let out: string[] = []
    for (const part of full.split('/')) {
      if (!part || part === '.') continue
      if (part === '..') {
        out.pop()
        continue
      }
      out.push(part)
      const cur = `/${out.join('/')}`
      const target = this.links.get(cur)
      if (target !== undefined) out = this.resolve(target).split('/').filter(Boolean)
    }
    return `/${out.join('/')}`
  }

  private has(real: string) {
    return this.files.has(real) || this.dirs.has(real)
  }

  desktop(): ClaudeDesktop {
    const enoent = (p: string) => new Error(`ENOENT: ${p}`)
    const fs = {
      readFile: async (path: string) => {
        const f = this.files.get(this.resolve(path))
        if (!f) throw enoent(path)
        return f.text
      },
      exists: async (path: string) => this.has(this.resolve(path)),
      realpath: async (path: string) => {
        const real = this.resolve(path)
        if (!this.has(real)) throw enoent(path)
        return real
      },
      stat: async (path: string) => {
        const real = this.resolve(path)
        const f = this.files.get(real)
        if (f)
          return {
            size: new TextEncoder().encode(f.text).length,
            mtimeMs: f.mtimeMs,
            isFile: true,
            isDirectory: false,
            isSymbolicLink: false,
          }
        if (this.dirs.has(real))
          return { size: 0, mtimeMs: 0, isFile: false, isDirectory: true, isSymbolicLink: false }
        throw enoent(path)
      },
      readdir: async (path: string) => {
        const real = this.resolve(path)
        if (!this.dirs.has(real)) throw enoent(path)
        const prefix = real === '/' ? '/' : `${real}/`
        const child = (k: string) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/')
        const name = (k: string) => k.slice(prefix.length)
        return [
          ...[...this.files.keys()].filter(child).map((k) => ({
            name: name(k),
            isFile: true,
            isDirectory: false,
            isSymbolicLink: false,
          })),
          ...[...this.dirs]
            .filter((k) => k !== real && child(k))
            .map((k) => ({
              name: name(k),
              isFile: false,
              isDirectory: true,
              isSymbolicLink: false,
            })),
          ...[...this.links.keys()].filter(child).map((k) => ({
            name: name(k),
            isFile: false,
            isDirectory: false,
            isSymbolicLink: true,
          })),
        ]
      },
    }
    const childProcess = {
      spawn: (file: string, args: string[] = [], options?: { cwd?: string }) => {
        const call: SpawnCall = { file, args, ...(options?.cwd ? { cwd: options.cwd } : {}) }
        this.spawns.push(call)
        const listeners: Record<string, Listener[]> = {}
        const on = (event: string, fn: Listener) => {
          ;(listeners[event] ??= []).push(fn)
        }
        const emit = (event: string, ...args: unknown[]) => {
          for (const fn of listeners[event] ?? []) (fn as (...a: unknown[]) => void)(...args)
        }
        let killed = false
        setTimeout(() => {
          const reply = this.onSpawn(call)
          if (reply === 'hang') return
          if (reply instanceof Error) {
            emit('error', reply)
            return
          }
          for (const chunk of [reply.stdout ?? []].flat()) if (!killed) emit('stdout', chunk)
          if (reply.stderr) emit('stderr', reply.stderr)
          emit('close', reply.code === undefined ? 0 : reply.code, null)
        }, 0)
        return {
          pid: Promise.resolve(1),
          stdout: { on: (_e: 'data', fn: Listener) => on('stdout', fn) },
          stderr: { on: (_e: 'data', fn: Listener) => on('stderr', fn) },
          stdin: { write: async () => undefined, end: async () => undefined },
          on,
          kill: async () => {
            killed = true
            emit('close', null, 'SIGKILL')
          },
        }
      },
    }
    return {
      fs,
      os: { homedir: async () => this.home },
      childProcess,
    } as unknown as ClaudeDesktop
  }
}
