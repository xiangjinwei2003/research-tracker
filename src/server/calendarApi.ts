import { parseSnapshot, type CalendarSnapshot } from '../data/calendarSnapshot.js'
import { buildIcs } from '../data/ics.js'

/**
 * 苹果日历订阅的请求处理，不依赖 Vercel 和 Redis，使测试可以用 `new Request(...)` 和内存存储驱动。api/calendar/[id].ts 把它接到 Upstash。
 *
 *   PUT    /api/calendar/:id       Authorization: Bearer <key>，JSON 快照
 *                                  返回 200 { url }（.ics 的 https URL）
 *   DELETE /api/calendar/:id       Authorization: Bearer <key>
 *   GET    /api/calendar/:id.ics   text/calendar
 *
 * 只保存写入密钥的 SHA-256。第一次 PUT 登记该值，之后使用不同密钥会返回 401。
 *
 * 运行时导入使用 `.js` 路径，因为 Vercel 函数把本文件作为 Node ESM 运行。
 */

/** 每个 id 对应一个键。保存的值依次为：写入密钥的 64 位 SHA-256 十六进制串、一个换行符、{@link Stored} 的 JSON。所有权检查和写入在存储内部一次往返完成（Redis 上是一个 Lua 脚本），因此每个请求只需一条命令。 */
export interface CalendarStore {
  /**
   * 该 id 已由另一个哈希登记时不写入；否则写入 `value` 并刷新过期时间。
   * 'forbidden' 表示另一个密钥先登记了该 id。
   */
  put(id: string, hash: string, value: string, ttlSec: number): Promise<'ok' | 'forbidden'>
  /** 读取 JSON 部分并顺延过期时间。不存在时返回 null。 */
  read(id: string, ttlSec: number): Promise<string | null>
  /** `hash` 与登记该 id 时的哈希相同才删除。 */
  remove(id: string, hash: string): Promise<'ok' | 'forbidden' | 'missing'>
}

export type CalendarEnv =
  | {
      store: CalendarStore
      /** 订阅 URL 应使用的主机。在 Vercel 上是生产域名：其他部署 URL 可能处于 Vercel Authentication 之后，苹果日历无法通过。未提供时使用请求的主机。 */
      publicHost?: string
    }
  | { missing: string[] }

export const MAX_BODY_BYTES = 256 * 1024

/** 数据在最后一次读写 180 天后过期。苹果日历每次轮询都会顺延过期时间，仍在使用的订阅因此不会过期；不再有轮询或写入的地址到期后自动删除，不需要手动清理。 */
export const TTL_SECONDS = 180 * 24 * 60 * 60

/** 至少 128 位的 base64url。客户端生成 43 个字符（256 位）。 */
const ID_RE = /^[A-Za-z0-9_-]{22,128}$/
const KEY_RE = /^[A-Za-z0-9_-]{22,128}$/

interface Stored {
  updatedAt: string
  snapshot: CalendarSnapshot
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

function bearer(req: Request): string | null {
  const m = /^Bearer (\S+)$/.exec(req.headers.get('authorization') ?? '')
  return m && KEY_RE.test(m[1]) ? m[1] : null
}

/** 读取请求体，超过 `limit` 字节时立即停止。返回 null 表示过大。 */
async function readLimited(req: Request, limit: number): Promise<string | null> {
  const declared = Number(req.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limit) return null
  if (!req.body) return ''
  const reader = req.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  const all = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    all.set(c, off)
    off += c.byteLength
  }
  return new TextDecoder().decode(all)
}

/** /api/calendar/ 之后的最后一段路径。 */
function segment(req: Request): string {
  const path = new URL(req.url).pathname
  const prefix = '/api/calendar/'
  return path.startsWith(prefix) ? decodeURIComponent(path.slice(prefix.length)) : ''
}

class StorageError extends Error {}

async function storage<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op()
  } catch (err) {
    throw new StorageError(errorMessage(err))
  }
}

export async function handleCalendarRequest(
  req: Request,
  env: CalendarEnv,
  now: () => Date = () => new Date(),
): Promise<Response> {
  const seg = segment(req)
  const isIcs = seg.endsWith('.ics')
  const id = isIcs ? seg.slice(0, -4) : seg
  if (!ID_RE.test(id)) return json(400, { error: 'invalid-id' })

  const method = req.method.toUpperCase()
  if (isIcs ? method !== 'GET' : method !== 'PUT' && method !== 'DELETE') {
    return json(405, { error: 'method-not-allowed' })
  }

  if ('missing' in env) {
    return json(503, {
      error: 'storage-not-configured',
      message: `Missing environment variables: ${env.missing.join(', ')}`,
      missing: env.missing,
    })
  }
  const { store } = env
  const publicHost = env.publicHost || new URL(req.url).host

  try {
    if (method === 'GET') {
      const raw = await storage(() => store.read(id, TTL_SECONDS))
      if (raw === null) return json(404, { error: 'not-found' })
      const stored = JSON.parse(raw) as Stored
      return new Response(buildIcs(stored.snapshot, new Date(stored.updatedAt)), {
        status: 200,
        headers: {
          'content-type': 'text/calendar; charset=utf-8',
          'cache-control': 'no-cache, max-age=0',
        },
      })
    }

    const key = bearer(req)
    if (!key) return json(401, { error: 'unauthorized' })
    const hash = await sha256Hex(key)

    if (method === 'DELETE') {
      const r = await storage(() => store.remove(id, hash))
      if (r === 'forbidden') return json(401, { error: 'unauthorized' })
      // 'missing'：该 id 下没有存储任何内容，因此已经是删除状态。
      return new Response(null, { status: 204 })
    }

    // PUT
    const text = await readLimited(req, MAX_BODY_BYTES)
    if (text === null) return json(413, { error: 'payload-too-large', limitBytes: MAX_BODY_BYTES })
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return json(400, { error: 'invalid-json' })
    }
    const parsed = parseSnapshot(body)
    if (!parsed.ok) return json(400, { error: 'invalid-snapshot', message: parsed.reason })

    const stored: Stored = { updatedAt: now().toISOString(), snapshot: parsed.snapshot }
    const r = await storage(() => store.put(id, hash, JSON.stringify(stored), TTL_SECONDS))
    if (r === 'forbidden') return json(401, { error: 'unauthorized' })
    return json(200, { url: `https://${publicHost}/api/calendar/${id}.ics` })
  } catch (err) {
    if (err instanceof StorageError) {
      return json(502, { error: 'storage-failed', message: err.message })
    }
    return json(500, { error: 'internal-error', message: errorMessage(err) })
  }
}
