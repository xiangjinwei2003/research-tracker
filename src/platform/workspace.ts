import { format } from 'date-fns'
import { uid } from '@/shared/lib/id'
import { getDesktop } from './desktop'
import { PROJECTS_ROOT, expandHome } from './folders'
import { runCommand } from './run'
import {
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
  type StatLine,
  type WorkspaceChanges,
} from './workspaceText'

/**
 * 工作区（PROJECTS_ROOT）的只读访问：路径校验、列目录、读文件（含 Office 与 pdf 的文字）、搜索、
 * git 提交，以及评估用的改动扫描与申请计划目录。全部只读，不写文件（读 Office 与 pdf 时的临时副本除外）。
 * 命令经 run.ts 用绝对路径的程序运行，不经过 shell。
 *
 * 权限：Claude 桌面应用启动 Artifact 的子进程时经过 `Claude.app/Contents/Helpers/disclaimer`，
 * 子进程不继承应用的 macOS 隐私权限（TCC）。工作区在「文稿」里，find、grep、textutil、unzip
 * 列出或读取那里的文件都得到 Operation not permitted；stat 只取元数据，不受影响。
 * desktop.fs 在应用主进程里执行，有权限。所以：
 * 1. 列目录、读文件内容、搜索只用 desktop.fs（walkFiles、readFile）。
 * 2. 子进程只用来取元数据（statFiles），或处理复制到临时目录的副本（withTempCopy）。
 * 3. git 在本机能读，原因未查明，不能依赖；出错时说明没有权限。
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

/**
 * 把 abs 复制到临时目录（`tmpdir/research-tracker-read/<随机 id>/`，保留原扩展名），对副本运行 fn，
 * 结束后删除整个目录。外部程序读不到「文稿」里的文件（见文件开头），只能读副本。
 */
export async function withTempCopy<T>(abs: string, fn: (copy: string) => Promise<T>): Promise<T> {
  const desktop = requireDesktop()
  const dir = `${await desktop.os.tmpdir()}/research-tracker-read/${uid()}`
  await desktop.fs.mkdir(dir, { recursive: true })
  try {
    const ext = extOf(abs)
    const copy = `${dir}/file${ext ? `.${ext}` : ''}`
    await desktop.fs.copyFile(abs, copy)
    return await fn(copy)
  } finally {
    await desktop.fs.rm(dir, { recursive: true, force: true })
  }
}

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
  const program = bin
  const res = await withTempCopy(abs, (copy) =>
    run(program, ['-l', String(PDF_PAGES), '-enc', 'UTF-8', copy, '-'], 8 * 1024 * 1024, opts),
  )
  if (res.code !== 0) throw new Error(`pdftotext 读取失败：${res.stderr.trim().slice(0, 200)}`)
  return res.stdout
}

async function plainText(abs: string, size: number, opts: ReadOpts): Promise<string> {
  let text: string
  if (size > TEXT_MAX_BYTES) {
    const res = await withTempCopy(abs, (copy) =>
      run('/usr/bin/head', ['-c', String(TEXT_MAX_BYTES), copy], TEXT_MAX_BYTES, opts),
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
    const res = await withTempCopy(abs, (copy) =>
      run('/usr/bin/textutil', ['-convert', 'txt', '-stdout', copy], 8 * 1024 * 1024, opts),
    )
    if (res.code !== 0) throw new Error(`textutil 读取失败：${res.stderr.trim().slice(0, 200)}`)
    return { kind: ext, text: res.stdout, notes: [] }
  }
  // pptx、xlsx 的多次 unzip 共用一份副本。
  if (ext === 'pptx')
    return { kind: ext, text: await withTempCopy(abs, (c) => pptxDocument(c, opts)), notes: [] }
  if (ext === 'xlsx')
    return { kind: ext, text: await withTempCopy(abs, (c) => xlsxDocument(c, opts)), notes: [] }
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
const SEARCH_PER_FILE = 5
/** 搜索的扩展名：文本类文件。 */
const SEARCH_EXTS = new Set(
  'md markdown txt tex bib rmd qmd org rst csv tsv html htm ipynb py r js jsx ts tsx css yaml yml'.split(
    ' ',
  ),
)
const SEARCH_FILE_MAX_BYTES = 1024 * 1024
const SEARCH_TOTAL_MAX_BYTES = 30 * 1024 * 1024
const SEARCH_FILES_MAX = 3000
const SEARCH_READ_CONCURRENCY = 8

export const SEARCH_SCOPE_ERROR = '搜索要限定在一个项目或目录里，先用 list_dir 看有哪些项目'

/** 一个文件里包含 query 的行（按字面、不区分大小写），最多 max 行；行号从 1 开始。 */
export function matchLines(
  text: string,
  query: string,
  max = SEARCH_PER_FILE,
): { line: number; text: string }[] {
  const q = query.toLowerCase()
  const out: { line: number; text: string }[] = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length && out.length < max; i++) {
    if (lines[i].toLowerCase().includes(q)) out.push({ line: i + 1, text: lines[i] })
  }
  return out
}

/** 按顺序对 items 运行 fn，同时运行的不超过 limit 个；结果与 items 的顺序一致。 */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/**
 * 在一个项目或更深的目录里搜索文字（不区分大小写，按字面匹配）。用 desktop.fs 遍历与读取（见文件开头）：
 * 只搜 SEARCH_EXTS 的文件，跳过大于 1 MB 的；按路径排序后读取，累计超过 30 MB 或 3,000 个文件时停止。
 * 每个文件最多 5 行，共最多 80 行；末尾写明跳过与失败的文件数。
 */
export async function searchText(
  query: string,
  input: string,
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<string> {
  if (!query.trim()) throw new Error('搜索的文字不能为空')
  const fs = requireDesktop().fs
  if (!input.trim()) throw new Error(SEARCH_SCOPE_ERROR)
  const { abs, display } = await resolveWorkspacePath(input, roots)
  if (display === '.') throw new Error(SEARCH_SCOPE_ERROR)
  if (!(await fs.stat(abs)).isDirectory) throw new Error(`${display} 不是目录，读文件用 read_file`)
  const relOf = (p: string) => (p === abs ? display : `${display}${p.slice(abs.length)}`)
  const walk = await walkFiles(abs, relOf, opts)
  const candidates = walk.files.filter((p) => SEARCH_EXTS.has(extOf(p)))
  const meta = await statFiles(candidates, opts)
  const large = meta.stats.filter((f) => f.size > SEARCH_FILE_MAX_BYTES).length
  const small = meta.stats
    .filter((f) => f.size <= SEARCH_FILE_MAX_BYTES)
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const chosen: StatLine[] = []
  let bytes = 0
  for (const f of small) {
    if (chosen.length >= SEARCH_FILES_MAX || bytes + f.size > SEARCH_TOTAL_MAX_BYTES) break
    chosen.push(f)
    bytes += f.size
  }
  const failed: string[] = []
  const perFile = await mapLimit(chosen, SEARCH_READ_CONCURRENCY, async (f) => {
    if (opts.signal?.aborted) throw new Error('已停止')
    let text: string
    try {
      text = await fs.readFile(f.path, 'utf8')
    } catch (err) {
      failed.push(`${relOf(f.path)}：${err instanceof Error ? err.message : String(err)}`)
      return []
    }
    if (text.includes('\u0000')) return []
    return matchLines(text, query).map((m) => `${relOf(f.path)}:${m.line}:${m.text}`)
  })
  const lines = perFile.flat()
  const shown = lines
    .slice(0, SEARCH_LINES_MAX)
    .map((l) => (l.length > SEARCH_LINE_CHARS ? `${l.slice(0, SEARCH_LINE_CHARS)}……` : l))
  const notSearched = small.length - chosen.length
  const problems = [...walk.problems, ...meta.problems]
  const notes = [
    ...(lines.length > SEARCH_LINES_MAX
      ? [`（结果超过 ${SEARCH_LINES_MAX} 行，只列出前 ${SEARCH_LINES_MAX} 行，可以缩小范围）`]
      : []),
    ...(large ? [`（跳过了 ${large} 个大于 1 MB 的文件）`] : []),
    ...(notSearched
      ? [`（文件太多，按路径排序后有 ${notSearched} 个文件没有搜索，可以缩小范围）`]
      : []),
    ...(failed.length
      ? [`（${failed.length} 个文件读取失败，第一个：${failed[0].slice(0, 200)}）`]
      : []),
    ...(problems.length
      ? [`（遍历时有 ${problems.length} 个问题，第一个：${problems[0].slice(0, 200)}）`]
      : []),
  ]
  if (!lines.length) return [`在 ${display} 里没有找到「${query}」`, ...notes].join('\n')
  return [`在 ${display} 里搜索「${query}」：`, ...shown, ...notes].join('\n')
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
  // 子进程不继承应用的隐私权限（见文件开头），git 在某些机器上读不了「文稿」里的仓库。
  if (/Operation not permitted/i.test(stderr))
    return new Error('git 没有读取这个目录的权限（Claude 桌面应用启动的程序读不到受保护的目录）')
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

/** 同时进行的 readdir 上限。 */
const WALK_CONCURRENCY = 16

export interface WalkResult {
  /** 文件的绝对路径（在 start 下，路径前缀与 start 相同），顺序不固定。 */
  files: string[]
  /** git 仓库的根目录（含名为 .git 的目录、文件或链接的目录），绝对路径，顺序不固定。 */
  repos: string[]
  /** 读不到的目录：「读不到 相对路径：原因」。 */
  problems: string[]
}

/**
 * 从 start 开始用 desktop.fs.readdir 逐层列出文件，同时进行的 readdir 不超过 16 个。
 * 按名字跳过 SKIP_DIRS、.DS_Store 与 `~$*`；不跟随 start 以下的符号链接（start 本身可以是链接）。
 * 目录里有名为 .git 的项时把这个目录记为仓库根，.git 本身不进入。worktree 与子模块的 .git 是文件，也算。
 * 某个目录读不到时记一条问题并继续。relOf 把绝对路径写成问题里显示的相对路径。
 */
export async function walkFiles(
  start: string,
  relOf: (abs: string) => string,
  opts: ReadOpts = {},
): Promise<WalkResult> {
  const fs = requireDesktop().fs
  const files: string[] = []
  const repos: string[] = []
  const problems: string[] = []
  const queue = [start]
  let head = 0
  let active = 0
  await new Promise<void>((resolve, reject) => {
    const pump = () => {
      if (opts.signal?.aborted) {
        reject(new Error('已停止'))
        return
      }
      while (active < WALK_CONCURRENCY && head < queue.length) {
        const dir = queue[head++]
        active++
        fs.readdir(dir)
          .then(
            (entries) => {
              for (const e of entries) {
                if (e.name === '.git') {
                  repos.push(dir)
                  continue
                }
                if (e.isSymbolicLink || isSkippedName(e.name, e.isDirectory)) continue
                if (e.isDirectory) queue.push(`${dir}/${e.name}`)
                else if (e.isFile) files.push(`${dir}/${e.name}`)
              }
            },
            (err: unknown) => {
              const reason = err instanceof Error ? err.message : String(err)
              problems.push(`读不到 ${relOf(dir)}：${reason}`.slice(0, 200))
            },
          )
          .finally(() => {
            active--
            pump()
          })
      }
      if (active === 0 && head === queue.length) resolve()
    }
    pump()
  })
  return { files, repos, problems }
}

/** stat 一批参数的 UTF-8 字节上限（macOS 的 ARG_MAX 是 1 MB，含环境变量）。 */
export const STAT_BATCH_MAX_BYTES = 200_000

/** 把路径分批：每批按 UTF-8 字节（每个参数另加 1 字节的结束符）累计不超过 maxBytes。超过上限的单个路径单独一批。 */
export function statBatches(paths: string[], maxBytes = STAT_BATCH_MAX_BYTES): string[][] {
  const batches: string[][] = []
  let cur: string[] = []
  let bytes = 0
  for (const p of paths) {
    const size = utf8Bytes(p) + 1
    if (cur.length && bytes + size > maxBytes) {
      batches.push(cur)
      cur = []
      bytes = 0
    }
    cur.push(p)
    bytes += size
  }
  if (cur.length) batches.push(cur)
  return batches
}

/**
 * 按批取文件的修改时间与大小：`/usr/bin/stat -f '%m%t%z%t%N' -- 路径…`。
 * stat 只取元数据，子进程的权限够用（见文件开头）。
 */
export async function statFiles(
  paths: string[],
  opts: ReadOpts = {},
): Promise<{ stats: StatLine[]; problems: string[] }> {
  const problems: string[] = []
  const results = await Promise.all(
    statBatches(paths).map(async (batch) => {
      const res = await run(
        '/usr/bin/stat',
        ['-f', '%m%t%z%t%N', '--', ...batch],
        8 * 1024 * 1024,
        opts,
      )
      if (res.truncated) throw new Error('stat 的输出超过 8 MB 的上限')
      for (const line of res.stderr.split('\n')) {
        // 列目录与取元数据之间文件被删除时 stat 报「No such file or directory」，属于正常情况，不算问题。
        if (!line.trim() || /No such file or directory/.test(line)) continue
        problems.push(`取元数据失败：${line.trim()}`.slice(0, 200))
      }
      if (res.code !== 0 && res.code !== 1) problems.push(`stat 退出码 ${res.code}`)
      return parseStatLines(res.stdout)
    }),
  )
  return { stats: results.flat(), problems }
}

export interface ChangeScan {
  changes: WorkspaceChanges
  /** 全部项目名。 */
  projects: string[]
  /** 工作区里的 git 仓库：相对工作区根目录的路径，根目录本身为「.」；排序。 */
  repos: string[]
  /** 扫描时读不到的目录、取元数据失败等问题，写进索引与评估的依据。 */
  problems: string[]
}

/**
 * sinceMs 以来工作区里改动的文件，按项目分组。起点是根目录与第一层的各个链接（遍历不跟随起点以下的链接）。
 * 用 walkFiles 列出文件与仓库，statFiles 取修改时间（见文件开头的权限说明）。
 */
export async function scanChanges(
  sinceMs: number,
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<ChangeScan> {
  const projects = await listProjects(roots)
  const relOf = (p: string) => p.slice(roots.root.length + 1) || '根目录'
  const starts = [roots.root, ...roots.links.map((l) => `${roots.root}/${l.name}`)]
  const walks = await Promise.all(starts.map((dir) => walkFiles(dir, relOf, opts)))
  const meta = await statFiles(
    walks.flatMap((w) => w.files),
    opts,
  )
  const files = meta.stats
    // stat 的修改时间精确到秒。
    .filter((f) => f.mtimeMs >= Math.floor(sinceMs / 1000) * 1000)
    .map((f) => ({ ...f, path: f.path.slice(roots.root.length + 1) }))
  const candidates = walks.flatMap((w) => w.repos)
  const repoProblems: string[] = []
  const valid = await Promise.all(
    candidates.map((dir) =>
      isRepoRoot(dir).catch((err: unknown) => {
        const reason = err instanceof Error ? err.message : String(err)
        repoProblems.push(`读不到 ${relOf(dir)}/.git：${reason}`.slice(0, 200))
        return false
      }),
    ),
  )
  const repos = candidates
    .filter((_, i) => valid[i])
    .map((abs) => (abs === roots.root ? '.' : abs.slice(roots.root.length + 1)))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'))
  return {
    changes: groupChanges(files, projects),
    projects,
    repos,
    problems: [...walks.flatMap((w) => w.problems), ...meta.problems, ...repoProblems],
  }
}

/**
 * walkFiles 记下的目录能不能按仓库读提交。`.git` 是目录时能。`.git` 是文件时（worktree 与子模块），
 * 要求其中「gitdir: 路径」指向的目录存在：子模块的 `.git` 文件可能指向已经不在的目录，
 * git 在那里报「不是 git 仓库」，这样的目录不算仓库。`.git` 是指向不存在位置的链接时同样不算。
 */
export async function isRepoRoot(dir: string): Promise<boolean> {
  const fs = requireDesktop().fs
  const git = `${dir}/.git`
  if (!(await fs.exists(git))) return false
  if ((await fs.stat(git)).isDirectory) return true
  const gitdir = /^gitdir:[ \t]*(.+?)[ \t]*$/m.exec(await fs.readFile(git, 'utf8'))?.[1]
  if (!gitdir) return false
  return fs.exists(gitdir.startsWith('/') ? gitdir : `${dir}/${gitdir}`)
}

export type CommitSummary =
  { ok: true; total: number; lines: string[] } | { ok: false; reason: string }

export const COMMITS_MAX = 30

/**
 * 各仓库 sinceMs 以来的提交：总数与最多 30 条「日期 短哈希 标题」。
 * repos 是 scanChanges 找到的仓库（相对工作区根目录的路径，根目录为「.」），结果以它为键。
 */
export async function repoCommits(
  sinceMs: number,
  repos: string[],
  roots: WorkspaceRoots,
  opts: ReadOpts = {},
): Promise<Record<string, CommitSummary>> {
  const out: Record<string, CommitSummary> = {}
  await Promise.all(
    repos.map(async (name) => {
      const dir = name === '.' ? roots.root : `${roots.root}/${name}`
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
