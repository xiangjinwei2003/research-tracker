import { isoMinute } from '@/lib/date'
import { getDesktop } from './desktop'
import { expandHome } from './folders'
import { runCommand } from './run'
import { projectOfPath, type WorkspaceRoots } from './workspace'
import {
  DATA_EMPTY,
  DATA_FIELD_RE,
  TRANSCRIPT_LINE_RE,
  isSessionId,
  parseTranscriptLines,
  sessionRecord,
  type Transcript,
} from './codeTranscriptParse'

/**
 * 读取 Claude Code 的会话记录（只读）。只看 `~/.claude/projects` 下第二层的 `*.jsonl`，
 * 第三层是子代理的记录。先用 sed 取出用户输入行与标题行并清空图片数据，再在页面里解析。
 * `~/.claude/projects` 不在受隐私权限保护的目录里，子进程能读。
 */
export const TRANSCRIPTS_ROOT = '~/.claude/projects'

/** 每个会话文件 sed 输出的上限。 */
const SED_MAX_BYTES = 3 * 1024 * 1024

/**
 * sed 脚本：只输出要取的行（`-n` 与 `p`），输出前把图片的 base64 数据换成空字符串。
 * 一张截图的那一行有几百 KB，清空后不到 1 KB，仍是合法的 JSON。
 */
export const TRANSCRIPT_SED_SCRIPT = `/${TRANSCRIPT_LINE_RE}/{s/${DATA_FIELD_RE}/${DATA_EMPTY}/g;p;}`

function requireDesktop(): ClaudeDesktop {
  const desktop = getDesktop()
  if (!desktop) throw new Error('只有桌面版能读取 Claude Code 会话')
  return desktop
}

interface ReadOpts {
  signal?: AbortSignal
}

/**
 * 用 sed 取出一个会话文件里的用户输入行与标题行。BSD sed 的 `--` 要放在脚本之后、文件之前，
 * 所以脚本用 `-e` 给出。sed 没有匹配时退出码也是 0，退出码不为 0 一律报错。
 * 输出达到上限时 runCommand 结束 sed，解析已读到的部分。
 */
async function readTranscript(path: string, opts: ReadOpts): Promise<Transcript> {
  const res = await runCommand(
    '/usr/bin/sed',
    ['-n', '-E', '-e', TRANSCRIPT_SED_SCRIPT, '--', path],
    { timeoutMs: 60_000, maxBytes: SED_MAX_BYTES, signal: opts.signal },
  )
  if (res.code !== 0 && !res.truncated)
    throw new Error(
      `读取会话记录失败：${res.stderr.trim().slice(0, 200) || `sed 退出码 ${res.code}`}`,
    )
  return parseTranscriptLines(res.stdout)
}

export interface SessionSummary {
  id: string
  project: string
  title: string | null
  /** 这段时间里第一条用户输入的时间。 */
  firstAt: number
  /** 这段时间里的用户输入次数。 */
  count: number
  /** 这段时间里第一条用户输入。 */
  first: string
}

/**
 * sinceMs 以来有用户输入、工作目录在工作区里的会话。工作目录取这段时间里第一条输入的 cwd。
 * 只算本会话的输入与标题，复制自其他会话的行不算（见 codeTranscriptParse.ts）。早的在前。
 */
export async function weekSessions(
  sinceMs: number,
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<SessionSummary[]> {
  const root = await expandHome(TRANSCRIPTS_ROOT)
  const minutes = Math.max(1, Math.ceil((Date.now() - sinceMs) / 60_000))
  const found = await runCommand(
    '/usr/bin/find',
    [root, '-mindepth', '2', '-maxdepth', '2', '-name', '*.jsonl', '-mmin', `-${minutes}`],
    { timeoutMs: 60_000, maxBytes: 4 * 1024 * 1024, signal: opts.signal },
  )
  const paths = found.stdout.split('\n').filter(Boolean)
  if (found.code !== 0 && !paths.length)
    throw new Error(`列出会话记录失败：${found.stderr.trim().slice(0, 200)}`)
  const rows = await Promise.all(
    paths.map(async (path): Promise<SessionSummary | null> => {
      const id = path.slice(path.lastIndexOf('/') + 1, -'.jsonl'.length)
      if (!isSessionId(id)) return null
      const t = sessionRecord(await readTranscript(path, opts), id)
      const inRange = t.inputs.filter((i) => i.at >= sinceMs)
      if (!inRange.length) return null
      const project = projectOfPath(inRange[0].cwd, roots)
      if (!project) return null
      return {
        id,
        project,
        title: t.title,
        firstAt: inRange[0].at,
        count: inRange.length,
        first: inRange[0].text,
      }
    }),
  )
  return rows.filter((r): r is SessionSummary => r !== null).sort((a, b) => a.firstAt - b.firstAt)
}

/** 每条输入在 session_prompts 里的字数上限。 */
export const PROMPT_CHARS = 800

/**
 * 一个会话的标题、工作目录与用户输入的全部内容（每条最多 PROMPT_CHARS 字）。
 * 只列本会话的输入；有复制自其他会话的输入时，写明条数与原会话 id 的前 8 位。
 */
export async function sessionPrompts(id: string, opts: ReadOpts = {}): Promise<string> {
  if (!isSessionId(id)) throw new Error('会话 id 应为 UUID 格式')
  const fs = requireDesktop().fs
  const root = await expandHome(TRANSCRIPTS_ROOT)
  const dirs = (await fs.readdir(root)).filter((e) => e.isDirectory)
  let path: string | null = null
  for (const d of dirs) {
    if (await fs.exists(`${root}/${d.name}/${id}.jsonl`)) {
      path = `${root}/${d.name}/${id}.jsonl`
      break
    }
  }
  if (!path) throw new Error('没有找到这个会话')
  const t = sessionRecord(await readTranscript(path, opts), id)
  const cwd = t.inputs.find((i) => i.cwd)?.cwd ?? '未知'
  const copied = t.copied.reduce((n, c) => n + c.count, 0)
  return [
    `会话：${t.title ?? '无标题'}`,
    `工作目录：${cwd}`,
    ...(copied
      ? [
          `另有 ${copied} 条输入复制自会话 ${t.copied.map((c) => c.sessionId.slice(0, 8)).join('、')}，没有列出。`,
        ]
      : []),
    `用户输入 ${t.inputs.length} 次：`,
    ...t.inputs.map(
      (i) =>
        `[${isoMinute(i.at).slice(5)}] ${i.text.length > PROMPT_CHARS ? `${i.text.slice(0, PROMPT_CHARS)}……` : i.text}`,
    ),
  ].join('\n')
}
