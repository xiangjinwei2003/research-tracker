/**
 * 工作区读取用到的纯函数：字节截断、跳过的目录、文档类扩展名、Office 文件的 XML 取文字、
 * ipynb 转文字、`stat -f` 输出解析、改动按项目分组、申请计划目录里的角色一节与最新周报。
 * 读文件与运行命令在 workspace.ts。
 */

/** 工具返回值按 JSON 编码后的上限。sample 的上限是 32 KB，这里留一半，多轮读取时累计的输入不至于过大。 */
export const TOOL_RESULT_MAX_BYTES = 16_000

const encoder = new TextEncoder()

export function utf8Bytes(text: string): number {
  return encoder.encode(text).length
}

const TRUNCATED = '\n（以下截断）'

/** text 开头最长的一段，按 JSON 编码后不超过 maxBytes。 */
function fitJson(text: string, maxBytes: number): number {
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (utf8Bytes(JSON.stringify(text.slice(0, mid))) <= maxBytes) lo = mid
    else hi = mid - 1
  }
  // 不切断代理对
  const code = text.charCodeAt(lo - 1)
  return code >= 0xd800 && code <= 0xdbff ? lo - 1 : lo
}

/** 工具返回的文字：按 JSON 编码后超过 maxBytes 时截断，末尾写「（以下截断）」。 */
export function clipBytes(text: string, maxBytes = TOOL_RESULT_MAX_BYTES): string {
  if (utf8Bytes(JSON.stringify(text)) <= maxBytes) return text
  const room = maxBytes - utf8Bytes(JSON.stringify(TRUNCATED)) + 2
  return text.slice(0, fitJson(text, room)) + TRUNCATED
}

/**
 * 从 start 起取一段，连同 header 按 JSON 编码后不超过 maxBytes。返回这一段的结束位置。
 * read_file 分段读长文件时用。
 */
export function segmentEnd(text: string, start: number, headerBytes: number, maxBytes: number) {
  const rest = text.slice(start)
  return start + fitJson(rest, maxBytes - headerBytes)
}

/** 扫描、列目录、搜索时跳过的目录。 */
export const SKIP_DIRS: readonly string[] = [
  'node_modules',
  '.git',
  'dist',
  'dist-artifact',
  'build',
  '.next',
  '.vercel',
  '.venv',
  'venv',
  '__pycache__',
  '.cache',
  '.claude',
  '.obsidian',
  'coverage',
  '.turbo',
  'target',
]

const SKIP_DIR_SET = new Set(SKIP_DIRS)

/** 跳过的目录名，或 .DS_Store、Office 的锁文件 `~$*`。 */
export function isSkippedName(name: string, isDirectory: boolean): boolean {
  if (isDirectory) return SKIP_DIR_SET.has(name)
  return name === '.DS_Store' || name.startsWith('~$')
}

export const DOCUMENT_EXTS: readonly string[] = [
  'md',
  'markdown',
  'txt',
  'tex',
  'bib',
  'docx',
  'doc',
  'rtf',
  'odt',
  'pptx',
  'key',
  'xlsx',
  'numbers',
  'csv',
  'tsv',
  'pdf',
  'ipynb',
  'pages',
]

const DOCUMENT_EXT_SET = new Set(DOCUMENT_EXTS)

/** 小写的扩展名，没有时为空字符串。以点开头的文件名（.gitignore）没有扩展名。 */
export function extOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

export function isDocument(path: string): boolean {
  return DOCUMENT_EXT_SET.has(extOf(path))
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

export function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1))
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    }
    return ENTITIES[e.toLowerCase()] ?? ''
  })
}

/** 演示文稿一页的 XML：每个段落（`<a:p>`）一行，取其中 `<a:t>` 的文字；页码等字段（`<a:fld>`）不要。 */
export function drawingText(xml: string): string {
  const body = xml.replace(/<a:fld\b[\s\S]*?<\/a:fld>/g, '')
  return body
    .split(/<\/a:p>/)
    .map((para) =>
      [...para.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
        .map((m) => decodeXml(m[1]))
        .join(''),
    )
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}

/** `ppt/slides/slide12.xml`、`ppt/notesSlides/notesSlide12.xml` 的页号；不是这两种时为 null。 */
export function pptxPartNumber(entry: string): { kind: 'slide' | 'notes'; n: number } | null {
  const slide = entry.match(/^ppt\/slides\/slide(\d+)\.xml$/)
  if (slide) return { kind: 'slide', n: Number(slide[1]) }
  const notes = entry.match(/^ppt\/notesSlides\/notesSlide(\d+)\.xml$/)
  if (notes) return { kind: 'notes', n: Number(notes[1]) }
  return null
}

/**
 * 演示文稿的文字，按页号排列，每页写「第 N 页」，有备注时写「备注」。
 * 备注页的编号与幻灯片的编号在多数文件里一致；这里按编号对应。
 */
export function pptxText(parts: { entry: string; xml: string }[]): string {
  const slides = new Map<number, { text: string; notes: string }>()
  for (const p of parts) {
    const id = pptxPartNumber(p.entry)
    if (!id) continue
    const row = slides.get(id.n) ?? { text: '', notes: '' }
    row[id.kind === 'slide' ? 'text' : 'notes'] = drawingText(p.xml)
    slides.set(id.n, row)
  }
  return [...slides.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([n, s]) =>
      [`第 ${n} 页`, s.text || '（没有文字）', ...(s.notes ? ['备注', s.notes] : [])].join('\n'),
    )
    .join('\n\n')
}

/** 表格文件：工作表名与共享字符串表的前 limit 个文本。 */
export function xlsxText(workbookXml: string, sharedStringsXml: string, limit = 300): string {
  const sheets = [...workbookXml.matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((m) =>
    decodeXml(m[1]),
  )
  const strings = [...sharedStringsXml.matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .slice(0, limit)
    .map((m) =>
      [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => decodeXml(t[1])).join(''),
    )
    .map((s) => s.trim())
    .filter(Boolean)
  return [
    `工作表：${sheets.length ? sheets.join('，') : '无'}`,
    `单元格文本（前 ${limit} 个）：`,
    strings.length ? strings.join('\n') : '无',
  ].join('\n')
}

/** ipynb：按顺序拼接各单元的源码，每个单元前写类型。输出不读。 */
export function ipynbText(json: string): string {
  let nb: unknown
  try {
    nb = JSON.parse(json)
  } catch {
    throw new Error('ipynb 文件不是有效的 JSON')
  }
  const cells = (nb as { cells?: unknown }).cells
  if (!Array.isArray(cells)) throw new Error('ipynb 文件里没有单元')
  return cells
    .map((c: { cell_type?: unknown; source?: unknown }, i) => {
      const src = Array.isArray(c.source) ? c.source.join('') : String(c.source ?? '')
      return `[${i + 1} ${typeof c.cell_type === 'string' ? c.cell_type : '单元'}]\n${src}`
    })
    .join('\n\n')
}

export interface StatLine {
  path: string
  mtimeMs: number
  size: number
}

/** `stat -f '%m%t%z%t%N'` 的输出：修改时间（秒）、大小、路径，以制表符分隔。格式不对的行报错。 */
export function parseStatLines(out: string): StatLine[] {
  return out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(\d+)\t(\d+)\t(.+)$/)
      if (!m) throw new Error(`stat 的输出格式不对：${line.slice(0, 120)}`)
      return { mtimeMs: Number(m[1]) * 1000, size: Number(m[2]), path: m[3] }
    })
}

export interface FileChange {
  /** 相对项目目录的路径（根目录的文件相对工作区根目录）。 */
  path: string
  mtimeMs: number
  size: number
}

export interface ProjectChanges {
  /** 第一层的目录名，或 `achieved/目录名`。 */
  name: string
  changed: number
  /** 文档类文件，最近的在前，最多 DOCS_MAX 个。 */
  docs: FileChange[]
  docsTotal: number
  /** 其他文件按扩展名计数，多的在前；没有扩展名的记为「无扩展名」。 */
  others: { ext: string; count: number }[]
}

export interface WorkspaceChanges {
  /** 有改动的项目，改动多的在前。 */
  projects: ProjectChanges[]
  /** 工作区根目录的文件。 */
  rootFiles: FileChange[]
  /** 没有改动的项目。 */
  unchanged: string[]
}

export const DOCS_MAX = 30

/** 相对工作区根目录的路径所属的项目：第一层目录，`achieved/` 下再往下一层；根目录的文件为 null。 */
export function projectOfRelative(rel: string): { project: string; path: string } | null {
  const parts = rel.split('/')
  if (parts.length < 2) return null
  if (parts[0] === 'achieved') {
    if (parts.length < 3) return null
    return { project: `achieved/${parts[1]}`, path: parts.slice(2).join('/') }
  }
  return { project: parts[0], path: parts.slice(1).join('/') }
}

/** 改动的文件（相对工作区根目录）按项目分组。projects 是全部项目名，用来列出没有改动的项目。 */
export function groupChanges(files: StatLine[], projects: string[]): WorkspaceChanges {
  const byProject = new Map<string, FileChange[]>()
  const rootFiles: FileChange[] = []
  for (const f of files) {
    const owner = projectOfRelative(f.path)
    if (!owner || !projects.includes(owner.project)) {
      if (!f.path.includes('/')) rootFiles.push(f)
      continue
    }
    byProject.set(owner.project, [
      ...(byProject.get(owner.project) ?? []),
      { path: owner.path, mtimeMs: f.mtimeMs, size: f.size },
    ])
  }
  const latestFirst = (a: FileChange, b: FileChange) => b.mtimeMs - a.mtimeMs
  const changed = [...byProject.entries()].map(([name, list]) => {
    const docs = list.filter((f) => isDocument(f.path)).sort(latestFirst)
    const counts = new Map<string, number>()
    for (const f of list) {
      if (isDocument(f.path)) continue
      const ext = extOf(f.path) || '无扩展名'
      counts.set(ext, (counts.get(ext) ?? 0) + 1)
    }
    return {
      name,
      changed: list.length,
      docs: docs.slice(0, DOCS_MAX),
      docsTotal: docs.length,
      others: [...counts.entries()]
        .map(([ext, count]) => ({ ext, count }))
        .sort((a, b) => b.count - a.count || a.ext.localeCompare(b.ext)),
    }
  })
  changed.sort((a, b) => b.changed - a.changed || a.name.localeCompare(b.name))
  return {
    projects: changed,
    rootFiles: rootFiles.sort(latestFirst),
    unchanged: projects.filter((p) => !byProject.has(p)),
  }
}

/** AGENTS.md 里「## 角色」一节，到下一个二级标题之前；没有这一节时为 null。 */
export function roleSection(agentsMd: string): string | null {
  const at = agentsMd.search(/^## 角色\s*$/m)
  if (at === -1) return null
  const rest = agentsMd.slice(at)
  const next = rest.slice(1).search(/^## /m)
  return (next === -1 ? rest : rest.slice(0, next + 1)).trim()
}

/** reviews/ 下日期最新的周报文件名（`YYYY-MM-DD.md`）。 */
export function latestReviewName(names: string[]): string | null {
  const reports = names.filter((n) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).sort()
  return reports.length ? reports[reports.length - 1] : null
}
