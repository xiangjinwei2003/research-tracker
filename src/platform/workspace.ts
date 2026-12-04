import { format } from 'date-fns'
import { getDesktop } from './desktop'
import { PROJECTS_ROOT, expandHome } from './folders'
import { runCommand } from './run'
import {
  SKIP_DIRS,
  extOf,
  groupChanges,
  ipynbText,
  isSkippedName,
  latestReviewName,
  parseStatLines,
  pptxPartNumber,
  pptxText,
  roleSection,
  segmentEnd,
  utf8Bytes,
  xlsxText,
  TOOL_RESULT_MAX_BYTES,
  type WorkspaceChanges,
} from './workspaceText'

/**
 * 工作区（PROJECTS_ROOT）的只读访问：路径校验、列目录、读文件（含 Office 与 pdf 的文字）、搜索、
 * git 提交，以及评估用的改动扫描与申请计划目录。全部只读，不写文件。
 * 命令经 run.ts 用绝对路径的程序运行，不经过 shell。
 */

function requireDesktop(): ClaudeDesktop {
  const desktop = getDesktop()
  if (!desktop) throw new Error('只有桌面版可以读取工作区')
  return desktop
}

export interface WorkspaceRoots {
  /** 展开后的工作区根目录（不解析符号链接），扫描与显示用。 */
  root: string
  /** 根目录的真实路径。 */
  realRoot: string
  /** 根目录第一层指向目录的符号链接：链接名与真实路径。 */
  links: { name: string; target: string }[]
  /** 允许读取的真实路径：根目录与各链接的目标。 */
  allowed: string[]
}

/** 工作区根目录与允许读取的范围。链接无效或指向文件的不算。 */
export async function workspaceRoots(): Promise<WorkspaceRoots> {
  const fs = requireDesktop().fs
  const root = await expandHome(PROJECTS_ROOT)
  const realRoot = await fs.realpath(root)
  const entries = await fs.readdir(root)
  const links: WorkspaceRoots['links'] = []
  for (const e of entries.filter((x) => x.isSymbolicLink)) {
    // 无效的链接（目标不存在）不在读取范围里，也不算项目。
    const target = await fs.realpath(`${root}/${e.name}`).catch(() => null)
    if (!target) continue
    const st = await fs.stat(target).catch(() => null)
    if (st?.isDirectory) links.push({ name: e.name, target })
  }
  return { root, realRoot, links, allowed: [realRoot, ...links.map((l) => l.target)] }
}

const within = (path: string, dir: string) => path === dir || path.startsWith(`${dir}/`)

/** 真实路径在工作区里时的显示名：相对根目录的路径；在链接目标里时以链接名开头。 */
export function displayPath(real: string, roots: WorkspaceRoots): string | null {
  if (within(real, roots.realRoot)) return real.slice(roots.realRoot.length + 1) || '.'
  for (const l of roots.links) {
    if (within(real, l.target)) return `${l.name}${real.slice(l.target.length)}`
  }
  return null
}

export interface ResolvedPath {
  /** 真实路径。 */
  abs: string
  /** 相对工作区根目录的显示名。 */
  display: string
}

/**
 * 工具传来的路径：相对工作区根目录的路径、工作区里的绝对路径或 `~` 开头的路径。
 * 解析为真实路径后必须在允许的范围里，否则报错。
 */
export async function resolveWorkspacePath(
  input: string,
  roots: WorkspaceRoots,
): Promise<ResolvedPath> {
  const raw = input.trim()
  const full =
    raw === '' || raw === '.'
      ? roots.root
      : raw.startsWith('~')
        ? await expandHome(raw)
        : raw.startsWith('/')
          ? raw
          : `${roots.root}/${raw}`
  let abs: string
  try {
    abs = await requireDesktop().fs.realpath(full)
  } catch {
    throw new Error(`没有这个文件或目录：${raw}`)
  }
  const display = displayPath(abs, roots)
  if (display === null) throw new Error('只能读取工作区里的文件')
  return { abs, display }
}

/** 一个绝对路径所属的项目：第一层目录名、`achieved/目录名`、链接名；工作区根目录本身为「工作区根目录」；不在工作区里时为 null。 */
export function projectOfPath(path: string, roots: WorkspaceRoots): string | null {
  for (const base of [roots.root, roots.realRoot]) {
    if (!within(path, base)) continue
    const parts = path.slice(base.length + 1).split('/')
    if (!parts[0]) return '工作区根目录'
    return parts[0] === 'achieved' && parts[1] ? `achieved/${parts[1]}` : parts[0]
  }
  for (const l of roots.links) {
    if (within(path, l.target)) return l.name
  }
  return null
}

const KB = 1024
export function sizeText(bytes: number): string {
  if (bytes < KB) return `${bytes} B`
  if (bytes < KB * KB) return `${Math.round(bytes / KB)} KB`
  return `${(bytes / KB / KB).toFixed(1)} MB`
}

const timeText = (ms: number) => format(ms, 'yyyy-MM-dd HH:mm')

export const LIST_MAX = 300

/** 列目录：子目录在前，文件带大小和修改时间，最多 LIST_MAX 项。 */
export async function listDir(input: string, roots: WorkspaceRoots): Promise<string> {
  const fs = requireDesktop().fs
  const { abs, display } = await resolveWorkspacePath(input, roots)
  const st = await fs.stat(abs)
  if (!st.isDirectory) throw new Error(`${display} 不是目录`)
  const entries = await fs.readdir(abs)
  const rows = await Promise.all(
    entries.map(async (e) => {
      const s = await fs.stat(`${abs}/${e.name}`).catch(() => null)
      return { name: e.name, stat: s }
    }),
  )
  const visible = rows.filter((r) => !isSkippedName(r.name, r.stat?.isDirectory ?? false))
  const dirs = visible
    .filter((r) => r.stat?.isDirectory)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  const files = visible
    .filter((r) => !r.stat?.isDirectory)
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  const lines = [
    ...dirs.map((d) => `${d.name}/`),
    ...files.map((f) =>
      f.stat
        ? `${f.name}  ${sizeText(f.stat.size)}  ${timeText(f.stat.mtimeMs)}`
        : `${f.name}  （无法读取）`,
    ),
  ]
  const head = `目录：${display}，${dirs.length} 个子目录，${files.length} 个文件`
  const shown = lines.slice(0, LIST_MAX)
  const tail = lines.length > LIST_MAX ? [`（共 ${lines.length} 项，只列出前 ${LIST_MAX} 项）`] : []
  return [head, ...shown, ...tail].join('\n')
}

const TEXT_MAX_BYTES = 2 * 1024 * 1024
const PDF_PAGES = 30
const TEXTUTIL_EXTS = new Set(['docx', 'doc', 'rtf', 'odt'])
const UNREADABLE: Record<string, string> = {
  图片: 'png jpg jpeg gif webp heic heif bmp tif tiff ico psd ai sketch fig',
  音频或视频: 'mp3 wav m4a aac flac ogg mp4 mov avi mkv webm',
  压缩包: 'zip gz tgz tar 7z rar dmg xz bz2 iso',
  Apple: 'key numbers pages',
}

function unreadableKind(ext: string): string | null {
  for (const [kind, list] of Object.entries(UNREADABLE)) {
    if (list.split(' ').includes(ext)) return kind
  }
  return null
}

/** pdftotext 的位置：Homebrew 在 Apple 芯片与 Intel 上的两个默认目录。 */
const PDFTOTEXT = ['/opt/homebrew/bin/pdftotext', '/usr/local/bin/pdftotext']

interface ReadOpts {
  signal?: AbortSignal
}

const run = (file: string, args: string[], maxBytes: number, opts: ReadOpts, timeoutMs = 60_000) =>
  runCommand(file, args, { timeoutMs, maxBytes, signal: opts.signal })

async function unzipEntry(abs: string, entry: string, opts: ReadOpts): Promise<string | null> {
  const res = await run('/usr/bin/unzip', ['-p', abs, entry], 20 * 1024 * 1024, opts)
  // 退出码 11：压缩包里没有这一项。
  if (res.code === 11) return null
  if (res.code !== 0) throw new Error(`unzip 读取失败：${res.stderr.trim().slice(0, 200)}`)
  return res.stdout
}

async function pptxDocument(abs: string, opts: ReadOpts): Promise<string> {
  const list = await run('/usr/bin/unzip', ['-Z1', abs], 4 * 1024 * 1024, opts)
  if (list.code !== 0) throw new Error(`不是有效的 pptx 文件：${list.stderr.trim().slice(0, 200)}`)
  const entries = list.stdout.split('\n').filter((e) => pptxPartNumber(e))
  if (!entries.length) throw new Error('pptx 文件里没有幻灯片')
  const parts = await Promise.all(
    entries.map(async (entry) => ({ entry, xml: (await unzipEntry(abs, entry, opts)) ?? '' })),
  )
  return pptxText(parts)
}

async function xlsxDocument(abs: string, opts: ReadOpts): Promise<string> {
  const workbook = await unzipEntry(abs, 'xl/workbook.xml', opts)
  if (workbook === null) throw new Error('不是有效的 xlsx 文件：没有 xl/workbook.xml')
  // 只有数字的表格没有共享字符串表。
  const strings = (await unzipEntry(abs, 'xl/sharedStrings.xml', opts)) ?? ''
  return xlsxText(workbook, strings)
}

async function pdfDocument(abs: string, opts: ReadOpts): Promise<string> {
  const fs = requireDesktop().fs
  let bin: string | null = null
  for (const p of PDFTOTEXT) {
    if (await fs.exists(p)) {
      bin = p
      break
    }
  }
  if (!bin) throw new Error('本机没有 pdftotext（用 Homebrew 安装 poppler 后可以读 pdf）')
  const res = await run(
    bin,
    ['-l', String(PDF_PAGES), '-enc', 'UTF-8', abs, '-'],
    8 * 1024 * 1024,
    opts,
  )
  if (res.code !== 0) throw new Error(`pdftotext 读取失败：${res.stderr.trim().slice(0, 200)}`)
  return res.stdout
}

async function plainText(abs: string, size: number, opts: ReadOpts): Promise<string> {
  let text: string
  if (size > TEXT_MAX_BYTES) {
    const res = await run(
      '/usr/bin/head',
      ['-c', String(TEXT_MAX_BYTES), abs],
      TEXT_MAX_BYTES,
      opts,
    )
    if (res.code !== 0 && !res.truncated)
      throw new Error(`读取失败：${res.stderr.trim().slice(0, 200)}`)
    text = res.stdout
  } else {
    text = await requireDesktop().fs.readFile(abs, 'utf8')
  }
  if (text.includes('\u0000')) throw new Error('这个文件不是文本文件，不能读取')
  return text
}

/** 按类型取出文件的文字。notes 是写在开头一行里的说明（只读了一部分时）。 */
async function documentText(
  abs: string,
  size: number,
  opts: ReadOpts,
): Promise<{ kind: string; text: string; notes: string[] }> {
  const ext = extOf(abs)
  const unreadable = unreadableKind(ext)
  if (unreadable)
    throw new Error(
      unreadable === 'Apple'
        ? `不能读取 .${ext} 文件，请让用户导出为 pdf 或 Office 格式`
        : `不能读取${unreadable}文件`,
    )
  if (TEXTUTIL_EXTS.has(ext)) {
    const res = await run(
      '/usr/bin/textutil',
      ['-convert', 'txt', '-stdout', abs],
      8 * 1024 * 1024,
      opts,
    )
    if (res.code !== 0) throw new Error(`textutil 读取失败：${res.stderr.trim().slice(0, 200)}`)
    return { kind: ext, text: res.stdout, notes: [] }
  }
  if (ext === 'pptx') return { kind: ext, text: await pptxDocument(abs, opts), notes: [] }
  if (ext === 'xlsx') return { kind: ext, text: await xlsxDocument(abs, opts), notes: [] }
  if (ext === 'pdf')
    return { kind: ext, text: await pdfDocument(abs, opts), notes: [`只取前 ${PDF_PAGES} 页`] }
  const raw = await plainText(abs, size, opts)
  const notes = size > TEXT_MAX_BYTES ? ['文件大于 2 MB，只读了前 2 MB'] : []
  if (ext === 'ipynb' && size <= TEXT_MAX_BYTES) return { kind: ext, text: ipynbText(raw), notes }
  return { kind: ext || '文本', text: raw, notes }
}

/**
 * 读文件：开头一行写路径、类型、总字数、本段起止和下一段的 offset，然后是文字。
 * 整个返回值按 JSON 编码后不超过 maxBytes。
 */
export async function readDocument(
  input: string,
  offset: number,
  roots: WorkspaceRoots,
  opts: ReadOpts & { maxBytes?: number } = {},
): Promise<string> {
  const maxBytes = opts.maxBytes ?? TOOL_RESULT_MAX_BYTES
  const { abs, display } = await resolveWorkspacePath(input, roots)
  const st = await requireDesktop().fs.stat(abs)
  if (st.isDirectory) throw new Error(`${display} 是目录，用 list_dir 列出内容`)
  const { kind, text, notes } = await documentText(abs, st.size, opts)
  const total = text.length
  if (!Number.isInteger(offset) || offset < 0 || offset > total)
    throw new Error(`offset 应为 0 到 ${total} 之间的整数`)
  const header = (start: number, end: number) =>
    [
      `路径：${display}`,
      `类型：${kind}`,
      `总字数：${total}`,
      `本段：${start} 至 ${end}`,
      end < total ? `下一段 offset：${end}` : '已读到结尾',
      ...notes,
    ].join('；')
  // 用最长的数字估算开头一行的字节数，再留出换行的位置。
  const headerBytes = utf8Bytes(
    JSON.stringify(`${header(total, total)}；下一段 offset：${total}\n`),
  )
  const end = segmentEnd(text, offset, headerBytes, maxBytes)
  return `${header(offset, end)}\n${text.slice(offset, end)}`
}

export const SEARCH_LINES_MAX = 80
const SEARCH_LINE_CHARS = 300

/** 搜索文字（不区分大小写，按字面匹配），跳过 SKIP_DIRS 与二进制文件；每个文件最多 5 行，共最多 80 行。 */
export async function searchText(
  query: string,
  input: string,
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<string> {
  if (!query.trim()) throw new Error('搜索的文字不能为空')
  const { abs, display } = await resolveWorkspacePath(input, roots)
  const args = [
    '-rIinH',
    '-F',
    '-m',
    '5',
    ...SKIP_DIRS.map((d) => `--exclude-dir=${d}`),
    '--exclude=.DS_Store',
    '--exclude=~$*',
    '-e',
    query,
    '--',
    abs,
  ]
  const res = await run('/usr/bin/grep', args, 2 * 1024 * 1024, opts, 90_000)
  const lines = res.stdout.split('\n').filter(Boolean)
  if (res.code === 2 && !lines.length)
    throw new Error(`搜索失败：${res.stderr.trim().slice(0, 200)}`)
  if (!lines.length) return `在 ${display} 里没有找到「${query}」`
  const shown = lines.slice(0, SEARCH_LINES_MAX).map((l) => {
    const rel = l.startsWith(abs) ? `${display}${l.slice(abs.length)}` : l
    return rel.length > SEARCH_LINE_CHARS ? `${rel.slice(0, SEARCH_LINE_CHARS)}……` : rel
  })
  const more =
    lines.length > SEARCH_LINES_MAX || res.truncated
      ? [`（结果超过 ${SEARCH_LINES_MAX} 行，只列出前 ${SEARCH_LINES_MAX} 行，可以缩小范围）`]
      : []
  return [`在 ${display} 里搜索「${query}」：`, ...shown, ...more].join('\n')
}

const GIT = '/usr/bin/git'
/** 不运行仓库配置里的外部 diff 与文本转换程序，文件名里的中文原样显示。 */
const GIT_SAFE = ['-c', 'core.quotepath=false']
const DIFF_SAFE = ['--no-ext-diff', '--no-textconv']

async function gitRepo(input: string, roots: WorkspaceRoots): Promise<ResolvedPath> {
  const repo = await resolveWorkspacePath(input, roots)
  const st = await requireDesktop().fs.stat(repo.abs)
  if (!st.isDirectory) throw new Error(`${repo.display} 不是目录`)
  return repo
}

function gitError(stderr: string, code: number | null): Error {
  if (/not a git repository/i.test(stderr)) return new Error('这个目录不是 git 仓库')
  const first = stderr.trim().split('\n')[0]
  return new Error(`git 出错：${(first || `退出码 ${code}`).slice(0, 200)}`)
}

const sec = (ms: number) => Math.floor(ms / 1000)

/** 一个仓库在评估范围里的提交（各本地分支，不含合并提交），带改动的文件与行数。 */
export async function gitLog(
  input: string,
  range: { fromMs: number; toMs: number },
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<string> {
  const repo = await gitRepo(input, roots)
  const res = await run(
    GIT,
    [
      '-C',
      repo.abs,
      ...GIT_SAFE,
      'log',
      '--branches',
      '--no-merges',
      ...DIFF_SAFE,
      `--since=@${sec(range.fromMs)}`,
      `--until=@${sec(range.toMs)}`,
      '--date=format:%Y-%m-%d %H:%M',
      '--stat',
      '--pretty=format:%h %ad %s',
    ],
    1024 * 1024,
    opts,
  )
  if (res.code !== 0 && !res.truncated) throw gitError(res.stderr, res.code)
  return res.stdout.trim()
    ? `${repo.display} 的提交：\n${res.stdout}`
    : `${repo.display} 在这段时间没有提交`
}

const COMMIT_RE = /^[0-9a-f]{4,40}$/i

/** 一次提交的说明与 diff；path 是仓库里的相对路径，只看这个文件。 */
export async function gitShow(
  input: string,
  commit: string,
  path: string | undefined,
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<string> {
  if (!COMMIT_RE.test(commit)) throw new Error('commit 应为 4 到 40 位十六进制的提交哈希')
  if (path !== undefined && (path.startsWith('-') || path.startsWith('/') || !path.trim()))
    throw new Error('path 应为仓库里的相对路径，不能以 - 或 / 开头')
  const repo = await gitRepo(input, roots)
  const res = await run(
    GIT,
    [
      '-C',
      repo.abs,
      ...GIT_SAFE,
      'show',
      ...DIFF_SAFE,
      '--stat',
      '--patch',
      '--date=format:%Y-%m-%d %H:%M',
      '--format=commit %H%nDate: %ad%n%n%B',
      commit,
      '--',
      ...(path ? [path] : []),
    ],
    1024 * 1024,
    opts,
  )
  if (res.code !== 0 && !res.truncated) throw gitError(res.stderr, res.code)
  // 指定了 path 而这次提交没有改动它时，git 没有输出。
  if (!res.stdout.trim()) return `提交 ${commit} 没有改动 ${path ?? '任何文件'}`
  return res.stdout
}

/** 工作区里的项目：第一层的目录与指向目录的链接，`achieved/` 下的每个目录；跳过 SKIP_DIRS。 */
export async function listProjects(roots: WorkspaceRoots): Promise<string[]> {
  const fs = requireDesktop().fs
  const entries = await fs.readdir(roots.root)
  const linkNames = new Set(roots.links.map((l) => l.name))
  const top = entries
    .filter((e) => (e.isDirectory || linkNames.has(e.name)) && !isSkippedName(e.name, true))
    .map((e) => e.name)
  const out: string[] = []
  for (const name of top.sort((a, b) => a.localeCompare(b, 'zh-CN'))) {
    if (name !== 'achieved') {
      out.push(name)
      continue
    }
    const inner = await fs.readdir(`${roots.root}/achieved`)
    out.push(
      ...inner
        .filter((e) => e.isDirectory && !isSkippedName(e.name, true))
        .map((e) => `achieved/${e.name}`)
        .sort((a, b) => a.localeCompare(b, 'zh-CN')),
    )
  }
  return out
}

/** find 的参数：跳过 SKIP_DIRS，列出 minutes 分钟内改动的文件，用 stat 输出修改时间、大小与路径。 */
export function findChangedArgs(dir: string, minutes: number): string[] {
  const prune = SKIP_DIRS.flatMap((d, i) => (i === 0 ? ['-name', d] : ['-o', '-name', d]))
  return [
    '-H',
    dir,
    '(',
    '-type',
    'd',
    '(',
    ...prune,
    ')',
    ')',
    '-prune',
    '-o',
    '-type',
    'f',
    '-mmin',
    `-${minutes}`,
    '!',
    '-name',
    '.DS_Store',
    '!',
    '-name',
    '~$*',
    '-exec',
    '/usr/bin/stat',
    '-f',
    '%m%t%z%t%N',
    '{}',
    '+',
  ]
}

export interface ChangeScan {
  changes: WorkspaceChanges
  /** 全部项目名。 */
  projects: string[]
  /** 扫描时读不到的目录等错误，写进索引。 */
  errors: string[]
}

/** sinceMs 以来工作区里改动的文件，按项目分组。链接指向的目录单独扫描。 */
export async function scanChanges(
  sinceMs: number,
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<ChangeScan> {
  const projects = await listProjects(roots)
  const minutes = Math.max(1, Math.ceil((Date.now() - sinceMs) / 60_000))
  const dirs = [roots.root, ...roots.links.map((l) => `${roots.root}/${l.name}`)]
  const errors: string[] = []
  const outputs = await Promise.all(
    dirs.map(async (dir) => {
      const res = await run(
        '/usr/bin/find',
        findChangedArgs(dir, minutes),
        8 * 1024 * 1024,
        opts,
        180_000,
      )
      if (res.truncated)
        errors.push(`${dir.slice(roots.root.length + 1) || '根目录'} 改动过多，只统计了一部分`)
      // find 读不到某些子目录时退出码为 1，其余结果照常有效；读不到的目录写进索引。
      if (res.code !== 0 && res.stderr.trim())
        errors.push(res.stderr.trim().split('\n')[0].slice(0, 200))
      // 截断时最后一行可能不完整，丢掉。
      const out = res.truncated ? res.stdout.slice(0, res.stdout.lastIndexOf('\n') + 1) : res.stdout
      return parseStatLines(out)
    }),
  )
  const files = outputs.flat().map((f) => ({ ...f, path: f.path.slice(roots.root.length + 1) }))
  return { changes: groupChanges(files, projects), projects, errors }
}

export type CommitSummary =
  { ok: true; total: number; lines: string[] } | { ok: false; reason: string }

export const COMMITS_MAX = 30

/** 各项目（是 git 仓库的）sinceMs 以来的提交：总数与最多 30 条「日期 短哈希 标题」。 */
export async function projectCommits(
  sinceMs: number,
  projects: string[],
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<Record<string, CommitSummary>> {
  const fs = requireDesktop().fs
  const out: Record<string, CommitSummary> = {}
  await Promise.all(
    projects.map(async (name) => {
      const dir = `${roots.root}/${name}`
      if (!(await fs.exists(`${dir}/.git`))) return
      const res = await run(
        GIT,
        [
          '-C',
          dir,
          ...GIT_SAFE,
          'log',
          '--branches',
          '--no-merges',
          `--since=@${sec(sinceMs)}`,
          '--date=format:%m-%d',
          '--pretty=format:%ad %h %s',
        ],
        1024 * 1024,
        opts,
      )
      if (res.code !== 0 && !res.truncated) {
        out[name] = { ok: false, reason: gitError(res.stderr, res.code).message }
        return
      }
      const lines = res.stdout.split('\n').filter(Boolean)
      out[name] = { ok: true, total: lines.length, lines: lines.slice(0, COMMITS_MAX) }
    }),
  )
  return out
}

/** 申请计划目录必须有的文件。 */
export const PLAN_STATE_FILE = '当前状态.md'

export type PlanFolder =
  | { kind: 'none' }
  | { kind: 'ambiguous'; candidates: number }
  | {
      kind: 'found'
      /** 目录的最后一级名称。 */
      name: string
      /** AGENTS.md 的「## 角色」一节；没有 AGENTS.md 时 agents 为 false。 */
      agents: boolean
      role: string | null
      state: string
      stateModifiedMs: number
      review: { name: string; text: string } | null
    }

/**
 * 申请计划目录：设置里有 planDir 时用它（没有 当前状态.md 时报错）；
 * 否则在工作区第一层找含 当前状态.md 的目录，只有一个时读取，有多个时不读，返回候选数。
 */
export async function readPlanFolder(
  planDirSetting: string | undefined,
  roots: WorkspaceRoots,
): Promise<PlanFolder> {
  const fs = requireDesktop().fs
  let dir: string
  if (planDirSetting) {
    dir = await expandHome(planDirSetting)
    if (!(await fs.exists(`${dir}/${PLAN_STATE_FILE}`)))
      throw new Error(`设置里的申请计划目录没有 ${PLAN_STATE_FILE}：${dir}`)
  } else {
    const top = (await listProjects(roots)).filter((p) => !p.startsWith('achieved/'))
    const found: string[] = []
    for (const name of top) {
      if (await fs.exists(`${roots.root}/${name}/${PLAN_STATE_FILE}`))
        found.push(`${roots.root}/${name}`)
    }
    if (!found.length) return { kind: 'none' }
    if (found.length > 1) return { kind: 'ambiguous', candidates: found.length }
    dir = found[0]
  }
  const [state, st, agents, reviewNames] = await Promise.all([
    fs.readFile(`${dir}/${PLAN_STATE_FILE}`, 'utf8'),
    fs.stat(`${dir}/${PLAN_STATE_FILE}`),
    // 没有 AGENTS.md 是允许的，在索引里写明。
    fs.readFile(`${dir}/AGENTS.md`, 'utf8').catch(() => null),
    // 没有 reviews/ 目录是允许的，当作没有周报。
    fs.readdir(`${dir}/reviews`).then(
      (entries) => entries.filter((e) => e.isFile).map((e) => e.name),
      () => [] as string[],
    ),
  ])
  const latest = latestReviewName(reviewNames)
  return {
    kind: 'found',
    name: dir.slice(dir.lastIndexOf('/') + 1),
    agents: agents !== null,
    role: agents === null ? null : roleSection(agents),
    state,
    stateModifiedMs: st.mtimeMs,
    review: latest
      ? { name: latest, text: await fs.readFile(`${dir}/reviews/${latest}`, 'utf8') }
      : null,
  }
}
