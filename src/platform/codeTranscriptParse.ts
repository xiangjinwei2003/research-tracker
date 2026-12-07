/**
 * Claude Code 会话记录（`~/.claude/projects/<目录>/<会话 id>.jsonl`）里用户输入与标题的解析。纯函数。
 * 这是 Claude Code 的内部文件，字段可能随版本变化。本机 2026年12月的记录核实：
 * 1. 用户本人输入的行 `type` 为 user，带 `"origin":{"kind":"human"}`；工具结果也是 user 行，内容是含 tool_result 的数组，没有 origin。
 * 2. 贴了截图的输入，内容数组以 `{"type":"image","source":{…,"data":"<base64>"}}` 开头，这一行有几百 KB。
 * 3. 分叉或恢复的会话复制了原会话的记录：复制来的行保留原会话的 `sessionId` 字段，与文件名（会话 id）不同。
 *    一行记录属于它的 sessionId 指向的会话。
 */

/**
 * 要取出的行：用户输入行（内容是字符串，或以文字、图片开头的数组）与标题行。
 * 这个写法在 sed 的扩展正则（`sed -E`）与 JS 的 RegExp 里含义相同。
 */
export const TRANSCRIPT_LINE_RE =
  '"role":"user","content":("|\\[\\{"type":"(text|image)")|"type":"custom-title"'

/**
 * 图片等附件的 base64 数据：`"data":"…"`，按 JSON 字符串的规则跳过转义字符。取行时把它换成 DATA_EMPTY，
 * 输出不会因为一张截图而达到上限。写法在 sed 的扩展正则与 JS 的 RegExp 里含义相同。
 */
export const DATA_FIELD_RE = '"data":"([^"\\\\]|\\\\.)*"'
export const DATA_EMPTY = '"data":""'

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

/** 输入里的图片在文字中写成的样子。 */
export const IMAGE_TEXT = '[图片]'

/** 行里的 sessionId 字段；没有这个字段时为 null。 */
const sessionIdOf = (o: Record<string, unknown>): string | null =>
  typeof o.sessionId === 'string' ? o.sessionId : null

export interface TranscriptInput {
  at: number
  text: string
  cwd: string
  /** 这一行属于的会话；行里没有 sessionId 字段时为 null。 */
  sessionId: string | null
}

export interface TranscriptTitle {
  title: string
  sessionId: string | null
}

export interface Transcript {
  /** 标题行，按记录里的顺序。 */
  titles: TranscriptTitle[]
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
    // 文字与图片按原顺序拼接；只有图片的输入也算一次输入。
    text = parts
      .map((p) =>
        p?.type === 'image'
          ? IMAGE_TEXT
          : p?.type === 'text' && typeof p.text === 'string'
            ? typed(p.text)
            : '',
      )
      .filter(Boolean)
      .join('\n')
  }
  if (!text) return null
  const at = typeof o.timestamp === 'string' ? Date.parse(o.timestamp) : NaN
  if (!Number.isFinite(at)) return null
  return { at, text, cwd: typeof o.cwd === 'string' ? o.cwd : '', sessionId: sessionIdOf(o) }
}

/** 取出的行：用户输入与标题。 */
export function parseTranscriptLines(out: string): Transcript {
  const titles: TranscriptTitle[] = []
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
      if (typeof r.customTitle === 'string' && r.customTitle.trim())
        titles.push({ title: r.customTitle.trim(), sessionId: sessionIdOf(r) })
      continue
    }
    const input = userInput(r)
    if (input) inputs.push(input)
  }
  return { titles, inputs }
}

export interface SessionRecord {
  /** 本会话最后一次设置的标题；没有设置过时为 null。 */
  title: string | null
  /** 本会话的用户输入，按记录里的顺序。 */
  inputs: TranscriptInput[]
  /** 复制自其他会话的输入：原会话 id 与条数，按第一次出现的顺序。 */
  copied: { sessionId: string; count: number }[]
}

/**
 * 会话文件里属于这个会话（id 为文件名）的部分：sessionId 等于 id 或为 null 的输入与标题。
 * 分叉或恢复的会话复制来的行属于原会话，只计数。
 */
export function sessionRecord(t: Transcript, id: string): SessionRecord {
  const own = (sessionId: string | null) => sessionId === null || sessionId === id
  const titles = t.titles.filter((x) => own(x.sessionId))
  const copied = new Map<string, number>()
  for (const { sessionId } of t.inputs)
    if (sessionId !== null && sessionId !== id)
      copied.set(sessionId, (copied.get(sessionId) ?? 0) + 1)
  return {
    title: titles.length ? titles[titles.length - 1].title : null,
    inputs: t.inputs.filter((i) => own(i.sessionId)),
    copied: [...copied.entries()].map(([sessionId, count]) => ({ sessionId, count })),
  }
}
