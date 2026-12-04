/**
 * Claude Code 会话记录（`~/.claude/projects/<目录>/<会话 id>.jsonl`）里用户输入与标题的解析。纯函数。
 * 这是 Claude Code 的内部文件，字段可能随版本变化。本机 2026年12月的记录核实：
 * 用户本人输入的行 `type` 为 user，带 `"origin":{"kind":"human"}`；工具结果也是 user 行，内容是含 tool_result 的数组，没有 origin。
 */

/** 交给 grep 的固定字符串：用户输入行（内容是字符串或以文字开头的数组）与标题行。 */
export const TRANSCRIPT_PATTERNS: readonly string[] = [
  '"role":"user","content":"',
  '"role":"user","content":[{"type":"text"',
  '"type":"custom-title"',
]

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isSessionId(id: string): boolean {
  return UUID.test(id)
}

/** 不是用户本人写的文字：斜杠命令的回显、本地命令输出、系统提醒、中断提示。 */
const NOT_TYPED = [
  '<command-',
  '<local-command',
  '<system-reminder>',
  'Caveat:',
  '[Request interrupted',
]

const typed = (text: string) => {
  const t = text.trim()
  return t && !NOT_TYPED.some((p) => t.startsWith(p)) ? t : ''
}

export interface TranscriptInput {
  at: number
  text: string
  cwd: string
}

export interface Transcript {
  /** 最后一次设置的标题；没有设置过时为 null。 */
  title: string | null
  /** 用户输入，按记录里的顺序。 */
  inputs: TranscriptInput[]
}

/** 一行记录里的用户输入；不是用户输入时为 null。 */
export function userInput(o: Record<string, unknown>): TranscriptInput | null {
  if (o.type !== 'user' || o.isMeta === true || o.isSidechain === true) return null
  if ('origin' in o) {
    const origin = o.origin as { kind?: unknown } | null
    if (!origin || origin.kind !== 'human') return null
  }
  const message = o.message as { content?: unknown } | undefined
  const content = message?.content
  let text = ''
  if (typeof content === 'string') text = typed(content)
  else if (Array.isArray(content)) {
    const parts = content as { type?: unknown; text?: unknown }[]
    if (parts.some((p) => p?.type === 'tool_result')) return null
    text = parts
      .filter((p) => p?.type === 'text' && typeof p.text === 'string')
      .map((p) => typed(p.text as string))
      .filter(Boolean)
      .join('\n')
  }
  if (!text) return null
  const at = typeof o.timestamp === 'string' ? Date.parse(o.timestamp) : NaN
  if (!Number.isFinite(at)) return null
  return { at, text, cwd: typeof o.cwd === 'string' ? o.cwd : '' }
}

/** grep 取出的行：用户输入与最后一个标题。 */
export function parseTranscriptLines(out: string): Transcript {
  let title: string | null = null
  const inputs: TranscriptInput[] = []
  for (const line of out.split('\n')) {
    if (!line.trim()) continue
    let o: unknown
    try {
      o = JSON.parse(line)
    } catch {
      // 输出达到上限被截断时，最后一行不完整；其余行是完整的 JSON。
      continue
    }
    if (!o || typeof o !== 'object') continue
    const r = o as Record<string, unknown>
    if (r.type === 'custom-title') {
      if (typeof r.customTitle === 'string' && r.customTitle.trim()) title = r.customTitle.trim()
      continue
    }
    const input = userInput(r)
    if (input) inputs.push(input)
  }
  return { title, inputs }
}
