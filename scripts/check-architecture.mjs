// 架构检查：分层方向、导入环、导入写法、文件命名、字号、颜色写法。npm run lint 会运行它，有问题时以非零状态退出。
// 规则见 ARCHITECTURE.md。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')

/** 每一层可以依赖的层。上层可以依赖下面任何一层，下层不能依赖上层。 */
const ALLOWED = {
  app: ['app', 'features', 'platform', 'data', 'ui', 'i18n', 'lib'],
  features: ['features', 'platform', 'data', 'ui', 'i18n', 'lib'],
  platform: ['platform', 'data', 'ui', 'i18n', 'lib'],
  data: ['data', 'i18n', 'lib'],
  ui: ['ui', 'i18n', 'lib'],
  i18n: ['i18n', 'lib'],
  lib: ['lib'],
  server: ['server', 'data'],
}

/** Vercel 函数及其运行时依赖：只能用相对路径，运行时导入带 .js。 */
const SERVER_CLOSURE = new Set([
  'server/calendarApi.ts',
  'server/redisStore.ts',
  'server/calendarApi.test.ts',
  'data/calendarSnapshot.ts',
  'data/ics.ts',
  'data/calendarSnapshot.test.ts',
  'data/ics.test.ts',
])

const files = []
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (full !== path.join(src, 'platform', 'types')) walk(full)
    } else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full)
  }
}
walk(src)

const rel = (abs) => path.relative(src, abs).split(path.sep).join('/')
const layerOf = (r) => (r === 'main.tsx' ? 'app' : r.split('/')[0])
const isTest = (r) => r.endsWith('.test.ts')

const EXTS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
function resolve(importer, spec) {
  let base
  if (spec.startsWith('@/')) base = path.join(src, spec.slice(2))
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(importer), spec)
  else return null
  for (const candidate of [base, base.replace(/\.(js|ts|tsx)$/, '')]) {
    for (const ext of EXTS) {
      const p = candidate + ext
      if (fs.existsSync(p) && fs.statSync(p).isFile()) return p
    }
  }
  return undefined
}

const IMPORT_RE = /(?:\bfrom\s+|\bimport\s*\(\s*|^\s*import\s+)(['"])([^'"]+)\1/gm
const errors = []
const graph = new Map()

for (const file of files) {
  const r = rel(file)
  const text = fs.readFileSync(file, 'utf8')
  const deps = new Set()
  for (const match of text.matchAll(IMPORT_RE)) {
    const spec = match[2]
    const line = text.slice(0, match.index).split('\n').length
    const where = `src/${r}:${line}`
    const target = resolve(file, spec)
    if (target === null || /\.(css|json)$/.test(target ?? '')) continue
    if (target === undefined) {
      errors.push(`${where} 解析不到 ${spec}`)
      continue
    }
    const t = rel(target)
    deps.add(t)
    const from = layerOf(r)
    const to = layerOf(t)
    if (!ALLOWED[from]?.includes(to)) {
      errors.push(`${where} ${from} 不能依赖 ${to}（${spec}）`)
    }
    const sameDir = path.posix.dirname(r) === path.posix.dirname(t)
    if (SERVER_CLOSURE.has(r)) {
      if (!spec.startsWith('.')) errors.push(`${where} 服务端代码只能用相对路径（${spec}）`)
    } else if (sameDir && !spec.startsWith('./')) {
      errors.push(`${where} 同目录导入用 ./（${spec}）`)
    } else if (!sameDir && !spec.startsWith('@/')) {
      errors.push(`${where} 跨目录导入用 @/（${spec}）`)
    } else if (/\.(ts|tsx|js)$/.test(spec)) {
      errors.push(`${where} 导入路径不带扩展名（${spec}）`)
    }
  }
  graph.set(r, deps)
}

// 导入环（测试文件不参与）
const state = new Map()
const stack = []
const visit = (node) => {
  state.set(node, 'active')
  stack.push(node)
  for (const dep of graph.get(node) ?? []) {
    if (isTest(dep) || !graph.has(dep)) continue
    if (state.get(dep) === 'active') {
      errors.push(`导入环：${[...stack.slice(stack.indexOf(dep)), dep].join(' → ')}`)
    } else if (!state.has(dep)) visit(dep)
  }
  stack.pop()
  state.set(node, 'done')
}
for (const node of graph.keys()) if (!isTest(node) && !state.has(node)) visit(node)

// 文件命名
for (const file of files) {
  const r = rel(file)
  const name = path.posix.basename(r)
  if (r.startsWith('ui/')) {
    if (!/^[a-z][a-z0-9-]*(\.test)?\.tsx?$/.test(name))
      errors.push(`src/${r} ui 的文件名用小写连字符`)
  } else if (r === 'main.tsx') {
    // 入口文件，沿用 Vite 的约定名
  } else if (name.endsWith('.tsx')) {
    if (!/^[A-Z][A-Za-z0-9]*\.tsx$/.test(name)) errors.push(`src/${r} 组件文件名用 PascalCase`)
    // 按组件名就能找到文件：组件文件要导出与文件同名的组件。
    const comp = name.slice(0, -'.tsx'.length)
    const exportsComp = new RegExp(
      `^export (?:default )?(?:function|const|class) ${comp}(?![\\w$])`,
      'm',
    )
    if (!exportsComp.test(fs.readFileSync(file, 'utf8')))
      errors.push(`src/${r} 组件文件要导出与文件同名的组件 ${comp}`)
  } else if (!/^[a-z][A-Za-z0-9]*(\.[a-z]+)?(\.test)?\.ts$/.test(name)) {
    errors.push(`src/${r} 逻辑文件名用 camelCase`)
  }
}
// 字号只有三种：text-sm（13px）、text-base（15px）、text-title（28px）。见 AGENTS.md 第 4 节第 7 条。
const FONT_SIZE_RE = /(?<![\w-])text-(xs|lg|xl|[2-9]xl|\[[0-9.]+(?:px|rem|em)\])(?![\w-])/g
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  for (const m of text.matchAll(FONT_SIZE_RE)) {
    const line = text.slice(0, m.index).split('\n').length
    errors.push(`src/${rel(file)}:${line} 字号只用 text-sm、text-base、text-title（${m[0]}）`)
  }
}
// 颜色只用 ui/tokens.css 注册的 Radix 色阶类名：不加透明度（/50 这类写法得到的颜色不在色阶上），不写死十六进制。
const COLOR_RE =
  /(?<![\w-])(?:bg|text|border(?:-[trblxy])?|ring|fill|stroke|outline|decoration|placeholder|from|to|via)-(?:[a-z][a-z0-9-]*\/[0-9]+|\[#[0-9a-fA-F]{3,8}\])(?![\w-])/g
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  for (const m of text.matchAll(COLOR_RE)) {
    const line = text.slice(0, m.index).split('\n').length
    errors.push(`src/${rel(file)}:${line} 颜色用 Radix 色阶上的实色类名（${m[0]}）`)
  }
}
for (const dir of fs.readdirSync(src, { withFileTypes: true })) {
  if (dir.isDirectory() && !ALLOWED[dir.name]) errors.push(`src/${dir.name} 不在分层之内`)
}

if (errors.length) {
  console.error(`架构检查发现 ${errors.length} 个问题：\n` + errors.map((e) => `  ${e}`).join('\n'))
  process.exit(1)
}
console.log(`架构检查通过：${files.length} 个文件`)
