import { Redis } from '@upstash/redis'
import type { CalendarStore } from './calendarApi.js'

/** CalendarStore 的 Upstash Redis 实现。键为 `cal:<id>`，值为 `<64 位十六进制哈希>\n<json>`。put 和 remove 是 Lua 脚本，使所有权检查和写入各是一条原子命令；读取是一条 GETEX。 */

const PUT_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
if cur and string.sub(cur, 1, 64) ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[1] .. '\\n' .. ARGV[2], 'EX', ARGV[3])
return 1
`

const REMOVE_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
if not cur then return -1 end
if string.sub(cur, 1, 64) ~= ARGV[1] then return 0 end
redis.call('DEL', KEYS[1])
return 1
`

const keyOf = (id: string) => `cal:${id}`

export function createRedisStore(url: string, token: string): CalendarStore {
  // 值是不透明的字符串；没有这项设置时，客户端会对它们做 JSON 解析。
  const redis = new Redis({ url, token, automaticDeserialization: false })
  return {
    async put(id, hash, value, ttlSec) {
      const r = await redis.eval<string[], number>(
        PUT_SCRIPT,
        [keyOf(id)],
        [hash, value, String(ttlSec)],
      )
      return Number(r) === 1 ? 'ok' : 'forbidden'
    },
    async read(id, ttlSec) {
      const cur = await redis.getex<string>(keyOf(id), { ex: ttlSec })
      if (cur === null || cur === undefined) return null
      return String(cur).slice(65)
    },
    async remove(id, hash) {
      const r = Number(await redis.eval<string[], number>(REMOVE_SCRIPT, [keyOf(id)], [hash]))
      return r === 1 ? 'ok' : r === 0 ? 'forbidden' : 'missing'
    },
  }
}
