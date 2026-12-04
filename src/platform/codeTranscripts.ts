import { format } from 'date-fns'
import { getDesktop } from './desktop'
import { expandHome } from './folders'
import { runCommand } from './run'
import { projectOfPath, type WorkspaceRoots } from './workspace'
import {
  TRANSCRIPT_PATTERNS,
  isSessionId,
  parseTranscriptLines,
  type Transcript,
} from './codeTranscriptParse'

/**
 * 读取 Claude Code 的会话记录（只读）。只看 `~/.claude/projects` 下第二层的 `*.jsonl`，
 * 第三层是子代理的记录。先用 grep 取出用户输入行与标题行，再在页面里解析。
 */
export const TRANSCRIPTS_ROOT = '~/.claude/projects'

/** 每个会话文件 grep 输出的上限。 */
const GREP_MAX_BYTES = 3 * 1024 * 1024

function requireDesktop(): ClaudeDesktop {
  const desktop = getDesktop()
  if (!desktop) throw new Error('只有桌面版能读取 Claude Code 会话')
  return desktop
}

interface ReadOpts {
  signal?: AbortSignal
}

async function grepTranscript(path: string, opts: ReadOpts): Promise<Transcript> {
  const res = await runCommand(
    '/usr/bin/grep',
    ['-h', '-F', ...TRANSCRIPT_PATTERNS.flatMap((p) => ['-e', p]), '--', path],
    { timeoutMs: 60_000, maxBytes: GREP_MAX_BYTES, signal: opts.signal },
  )
  // 退出码 1：没有匹配的行。
  if (res.code === 1) return { title: null, inputs: [] }
  if (res.code !== 0 && !res.truncated)
    throw new Error(`读取会话记录失败：${res.stderr.trim().slice(0, 200)}`)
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
 * 早的在前。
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
      const t = await grepTranscript(path, opts)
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

/** 一个会话的标题、工作目录与用户输入的全部内容（每条最多 PROMPT_CHARS 字）。 */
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
  const t = await grepTranscript(path, opts)
  const cwd = t.inputs.find((i) => i.cwd)?.cwd ?? '未知'
  return [
    `会话：${t.title ?? '无标题'}`,
    `工作目录：${cwd}`,
    `用户输入 ${t.inputs.length} 次：`,
    ...t.inputs.map(
      (i) =>
        `[${format(i.at, 'MM-dd HH:mm')}] ${i.text.length > PROMPT_CHARS ? `${i.text.slice(0, PROMPT_CHARS)}……` : i.text}`,
    ),
  ].join('\n')
}
