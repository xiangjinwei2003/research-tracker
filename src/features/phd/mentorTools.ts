import {
  gitLog,
  gitShow,
  listDir,
  readDocument,
  searchText,
  workspaceRoots,
  type WorkspaceRoots,
} from '@/platform/workspace'
import { sessionPrompts } from '@/platform/codeTranscripts'
import { clipBytes, utf8Bytes } from '@/platform/workspaceText'

/**
 * 导师可以调用的只读工具（第 3.3 节）。工具在页面里执行，Claude 只看到名称、说明和参数。
 * 每次调用先向界面报告一条活动，返回值按 JSON 编码后不超过 16,000 字节，一次调用里累计不超过 TOOLS_TOTAL_MAX_BYTES；
 * 出错时抛出中文说明，Claude 收到后会继续。
 */

export interface MentorToolsOptions {
  /** 评估范围，git_log 用。 */
  fromMs: number
  toMs: number
  /** 每次调用工具时报告一条活动，如「读取 某项目/docs/a.md」。 */
  onActivity: (label: string) => void
}

/**
 * 一次调用里工具返回值的累计上限，按 UTF-8 字节计。带工具的调用每一轮都重读之前的全部内容，
 * 累计过多时整次调用以 prompt_too_large 失败，之前几分钟的读取全部作废。到上限后工具不再读取，告诉 Claude 根据已读的内容给出结果。
 */
export const TOOLS_TOTAL_MAX_BYTES = 240_000

export const READ_LIMIT_REACHED =
  '本次读取的内容已达到上限，之后的工具调用不再返回内容。请根据已经读到的内容给出结果。'

/** 返回值的累计字节。超过上限的那一次和之后的调用都返回 READ_LIMIT_REACHED。 */
export function readBudget(maxBytes = TOOLS_TOTAL_MAX_BYTES) {
  let used = 0
  let spent = false
  return {
    get spent() {
      return spent
    },
    take(text: string): string {
      if (spent) return READ_LIMIT_REACHED
      const bytes = utf8Bytes(text)
      if (used + bytes > maxBytes) {
        spent = true
        return READ_LIMIT_REACHED
      }
      used += bytes
      return text
    },
  }
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : v === undefined ? '' : String(v))

const PATH_HINT = '路径写相对工作区根目录的路径，如「项目名/docs/a.md」；空字符串表示工作区根目录。'

export function buildMentorTools(opts: MentorToolsOptions): Claude.sample.SampleTool[] {
  const budget = readBudget()
  let roots: Promise<WorkspaceRoots> | null = null
  const getRoots = () => {
    roots ??= workspaceRoots()
    // 读取失败时下次重新读取，不留住失败的结果。
    roots.catch(() => {
      roots = null
    })
    return roots
  }

  const tool = (
    name: string,
    description: string,
    properties: Record<string, unknown>,
    required: string[],
    label: (input: Record<string, unknown>) => string,
    run: (
      input: Record<string, unknown>,
      roots: WorkspaceRoots,
      signal: AbortSignal,
    ) => Promise<string>,
  ): Claude.sample.SampleTool => ({
    name,
    description,
    inputSchema: { type: 'object', properties, required },
    execute: async (input, context) => {
      if (budget.spent) {
        opts.onActivity('已达到读取上限')
        return READ_LIMIT_REACHED
      }
      opts.onActivity(label(input))
      try {
        return budget.take(clipBytes(await run(input, await getRoots(), context.signal)))
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : String(err), { cause: err })
      }
    },
  })

  const pathProp = { type: 'string', description: PATH_HINT }

  return [
    tool(
      'list_dir',
      `列出工作区里一个目录的内容：子目录在前，文件带大小和修改时间，最多 300 项。${PATH_HINT}`,
      { path: pathProp },
      ['path'],
      (i) => `列出 ${text(i.path) || '工作区根目录'}`,
      (i, r) => listDir(text(i.path), r),
    ),
    tool(
      'read_file',
      '读取工作区里一个文件的文字，支持文本、代码、ipynb、docx、doc、rtf、odt、pptx（每页与备注）、xlsx（工作表名与单元格文本）、pdf（前 30 页）。开头一行写总字数、本段起止和下一段的 offset，长文件用 offset 接着读。',
      {
        path: pathProp,
        offset: { type: 'integer', description: '从第几个字开始读，默认 0。' },
      },
      ['path'],
      (i) => {
        const offset = Number(i.offset ?? 0)
        return `读取 ${text(i.path)}${offset > 0 ? `（从第 ${offset} 字）` : ''}`
      },
      (i, r, signal) =>
        readDocument(text(i.path), i.offset === undefined ? 0 : Number(i.offset), r, { signal }),
    ),
    tool(
      'search',
      '在一个项目或目录里按字面搜索文字（不区分大小写），返回「文件:行号:内容」，每个文件最多 5 行，共最多 80 行。只搜文本类文件（md、txt、tex、csv、代码等），跳过大于 1 MB 的文件；文件太多时只搜一部分，结果里会写明。',
      {
        query: { type: 'string', description: '要找的文字。' },
        path: {
          type: 'string',
          description:
            '搜索范围：一个项目或更深的目录，写相对工作区根目录的路径，如「项目名」或「项目名/docs」。不能是工作区根目录。',
        },
      },
      ['query', 'path'],
      (i) => `搜索「${text(i.query)}」${text(i.path) ? `（${text(i.path)}）` : ''}`,
      (i, r, signal) => searchText(text(i.query), text(i.path), r, { signal }),
    ),
    tool(
      'git_log',
      '一个 git 仓库在评估范围内的提交，带每次改动的文件与行数。repo 是仓库目录。',
      { repo: { type: 'string', description: `仓库目录。${PATH_HINT}` } },
      ['repo'],
      (i) => `查看 ${text(i.repo)} 的提交`,
      (i, r, signal) =>
        gitLog(text(i.repo), { fromMs: opts.fromMs, toMs: opts.toMs }, r, { signal }),
    ),
    tool(
      'git_show',
      '一次提交的说明与 diff。commit 是 4 到 40 位十六进制的提交哈希；path 是仓库里的相对路径，只看这个文件，可选。',
      {
        repo: { type: 'string', description: `仓库目录。${PATH_HINT}` },
        commit: { type: 'string', description: '提交哈希。' },
        path: { type: 'string', description: '仓库里的相对路径，可选。' },
      },
      ['repo', 'commit'],
      (i) => `查看 ${text(i.repo)} 的提交 ${text(i.commit).slice(0, 7)}`,
      (i, r, signal) =>
        gitShow(text(i.repo), text(i.commit), text(i.path) || undefined, r, { signal }),
    ),
    tool(
      'session_prompts',
      '一个 Claude Code 会话的标题、工作目录，以及用户输入的全部内容（按时间，每条最多 800 字）。id 是索引里会话的 id（UUID）。',
      { id: { type: 'string', description: '会话 id。' } },
      ['id'],
      (i) => `读取会话 ${text(i.id).slice(0, 8)}`,
      (i, _r, signal) => sessionPrompts(text(i.id), { signal }),
    ),
  ]
}
