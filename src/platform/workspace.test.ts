import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setDesktop } from './desktop'
import { TestDesktop, type SpawnCall } from './testDesktop'
import {
  gitLog,
  gitShow,
  isRepoRoot,
  listDir,
  listProjects,
  projectOfPath,
  readDocument,
  matchLines,
  readPlanFolder,
  repoCommits,
  resolveWorkspacePath,
  scanChanges,
  searchText,
  statBatches,
  statFiles,
  walkFiles,
  workspaceRoots,
} from './workspace'

const ROOT = '/Users/me/Documents/Projects'
const CLOUD = '/Users/me/Library/云盘/组会'
const t = new TestDesktop()
  .file(`${ROOT}/示例项目/docs/a.md`, '# 稿件\n正文', 1_764_800_000_000)
  .file(`${ROOT}/示例项目/main.ts`, 'export {}')
  .file(`${ROOT}/示例项目/图.png`, 'png')
  .file(`${ROOT}/示例项目/稿件.docx`, 'docx')
  .file(`${ROOT}/示例项目/报告.pdf`, 'pdf')
  .file(`${ROOT}/示例项目/.DS_Store`, '')
  .dir(`${ROOT}/示例项目/node_modules`)
  .dir(`${ROOT}/示例项目/.git`)
  .file(`${CLOUD}/组会.pptx`, 'pptx')
  .link(`${ROOT}/链接项目`, CLOUD)
  .link(`${ROOT}/失效链接`, '/Users/me/不存在')
  .link(`${ROOT}/示例项目/出口`, '/Users/me/.ssh')
  .file('/Users/me/.ssh/id', '私钥')
  .file(`${ROOT}/achieved/旧项目/x.md`, '旧')
  .file(`${ROOT}/计划/当前状态.md`, '# 当前状态\n每周 18 小时', 1_764_700_000_000)
  .file(`${ROOT}/计划/AGENTS.md`, '# 计划\n\n## 角色\n严格\n\n## 其他\n略')
  .file(`${ROOT}/计划/reviews/2026-11-16.md`, '旧周报')
  .file(`${ROOT}/计划/reviews/2026-11-22.md`, '新周报')
  .file(`${ROOT}/README.md`, '工作区')
  .dir(`${ROOT}/.obsidian`)
  .file('/opt/homebrew/bin/pdftotext', '')
  .dir(`${ROOT}/示例项目/私有`)
t.unreadable.add(`${ROOT}/示例项目/私有`)
setDesktop(t.desktop())

const last = (): SpawnCall => t.spawns[t.spawns.length - 1]
const TEMP = `${t.tmp}/research-tracker-read`
/** 临时目录里剩下的文件与子目录。 */
const leftovers = () => [...t.files.keys(), ...t.dirs].filter((k) => k.startsWith(`${TEMP}/`))
const withStat = (other: (c: SpawnCall) => ReturnType<typeof t.onSpawn> = () => ({})) => {
  t.onSpawn = (c) => (c.file === '/usr/bin/stat' ? t.statReply(c) : other(c))
}

test('工作区范围：根目录与第一层指向目录的链接；失效的链接不算', async () => {
  const roots = await workspaceRoots()
  assert.equal(roots.root, ROOT)
  assert.deepEqual(roots.links, [{ name: '链接项目', target: CLOUD }])
  assert.deepEqual(roots.allowed, [ROOT, CLOUD])
})

test('路径校验：相对路径、~ 路径、绝对路径与链接里的路径可以；跳出工作区的拒绝', async () => {
  const roots = await workspaceRoots()
  assert.deepEqual(await resolveWorkspacePath('示例项目/docs/a.md', roots), {
    abs: `${ROOT}/示例项目/docs/a.md`,
    display: '示例项目/docs/a.md',
  })
  assert.equal(
    (await resolveWorkspacePath('~/Documents/Projects/README.md', roots)).display,
    'README.md',
  )
  assert.equal((await resolveWorkspacePath('', roots)).display, '.')
  assert.deepEqual(await resolveWorkspacePath(`${ROOT}/链接项目/组会.pptx`, roots), {
    abs: `${CLOUD}/组会.pptx`,
    display: '链接项目/组会.pptx',
  })
  for (const bad of ['../../.ssh/id', '示例项目/出口/id', '~/.ssh/id', '/Users/me/.ssh/id'])
    await assert.rejects(() => resolveWorkspacePath(bad, roots), /只能读取工作区里的文件/, bad)
  await assert.rejects(() => resolveWorkspacePath('没有/这个.md', roots), /没有这个文件或目录/)
})

test('projectOfPath：第一层目录、achieved 下一层、链接名、根目录；工作区外为 null', async () => {
  const roots = await workspaceRoots()
  assert.equal(projectOfPath(`${ROOT}/示例项目/.claude/worktrees/x`, roots), '示例项目')
  assert.equal(projectOfPath(`${ROOT}/achieved/旧项目`, roots), 'achieved/旧项目')
  assert.equal(projectOfPath(`${CLOUD}/子目录`, roots), '链接项目')
  assert.equal(projectOfPath(ROOT, roots), '工作区根目录')
  assert.equal(projectOfPath('/Users/me/Downloads', roots), null)
  assert.deepEqual(await listProjects(roots), ['计划', '链接项目', '示例项目', 'achieved/旧项目'])
})

test('list_dir：子目录在前，文件带大小与时间，跳过 node_modules、.git、.DS_Store', async () => {
  const roots = await workspaceRoots()
  const out = await listDir('示例项目', roots)
  const lines = out.split('\n')
  assert.match(lines[0], /^目录：示例项目，\d 个子目录，\d 个文件$/)
  assert.ok(lines.includes('docs/'))
  assert.ok(!out.includes('node_modules') && !out.includes('.git/') && !out.includes('.DS_Store'))
  assert.ok(lines.some((l) => /^main\.ts {2}9 B {2}\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(l)))
  assert.ok(lines.indexOf('docs/') < lines.findIndex((l) => l.startsWith('main.ts')))
  await assert.rejects(() => listDir('README.md', roots), /不是目录/)
})

test('read_file：文本按 offset 分段，开头一行写总字数与下一段；越界的 offset 报错', async () => {
  const roots = await workspaceRoots()
  const all = await readDocument('示例项目/docs/a.md', 0, roots)
  assert.equal(
    all,
    '路径：示例项目/docs/a.md；类型：md；总字数：7；本段：0 至 7；已读到结尾\n# 稿件\n正文',
  )
  const long = '字'.repeat(20_000)
  t.file(`${ROOT}/示例项目/长.txt`, long)
  const first = await readDocument('示例项目/长.txt', 0, roots)
  assert.ok(new TextEncoder().encode(JSON.stringify(first)).length <= 16_000)
  const next = Number(first.match(/下一段 offset：(\d+)/)![1])
  assert.ok(next > 4000 && next < 20_000)
  const second = await readDocument('示例项目/长.txt', next, roots)
  assert.match(second, new RegExp(`本段：${next} 至 \\d+`))
  await assert.rejects(() => readDocument('示例项目/长.txt', 20_001, roots), /offset 应为/)
  await assert.rejects(() => readDocument('示例项目/图.png', 0, roots), /不能读取图片文件/)
  await assert.rejects(() => readDocument('示例项目', 0, roots), /是目录/)
})

test('read_file：Office 与 pdf 复制到临时目录再读，读完删除；pptx 的多次 unzip 共用一份副本', async () => {
  const roots = await workspaceRoots()
  t.spawns.length = 0
  t.onSpawn = (c) => {
    if (c.file === '/usr/bin/textutil') return { stdout: '稿件正文' }
    if (c.file === '/opt/homebrew/bin/pdftotext') return { stdout: '论文正文' }
    if (c.args[0] === '-Z1')
      return { stdout: 'ppt/slides/slide2.xml\nppt/slides/slide1.xml\nppt/media/x.png\n' }
    if (c.args[0] === '-p')
      return {
        stdout: `<a:p><a:r><a:t>${c.args[2].includes('slide1') ? '题目' : '方法'}</a:t></a:r></a:p>`,
      }
    return { code: 1 }
  }
  const copyRe = (ext: string) => new RegExp(`^${TEMP}/[^/]+/file\\.${ext}$`)
  assert.match(await readDocument('示例项目/稿件.docx', 0, roots), /类型：docx.*\n稿件正文$/)
  assert.equal(last().file, '/usr/bin/textutil')
  assert.deepEqual(last().args.slice(0, 3), ['-convert', 'txt', '-stdout'])
  assert.match(last().args[3], copyRe('docx'))
  assert.match(await readDocument('示例项目/报告.pdf', 0, roots), /只取前 30 页\n论文正文$/)
  assert.deepEqual(last().args.slice(0, 4), ['-l', '30', '-enc', 'UTF-8'])
  assert.match(last().args[4], copyRe('pdf'))
  t.spawns.length = 0
  assert.match(
    await readDocument('链接项目/组会.pptx', 0, roots),
    /\n第 1 页\n题目\n\n第 2 页\n方法$/,
  )
  const copies = new Set(t.spawns.map((c) => c.args[1]))
  assert.equal(copies.size, 1)
  assert.match([...copies][0], copyRe('pptx'))
  assert.deepEqual(leftovers(), [])
  // 读取失败时副本也删除。
  t.onSpawn = () => ({ code: 1, stderr: '坏文件' })
  await assert.rejects(() => readDocument('示例项目/稿件.docx', 0, roots), /textutil 读取失败/)
  assert.deepEqual(leftovers(), [])
  t.onSpawn = () => ({})
})

test('matchLines：按字面、不区分大小写，每个文件最多 5 行，行号从 1 开始', () => {
  assert.deepEqual(matchLines('Alpha\r\nbeta ALPHA\n(a.*)\nalpha', 'alpha', 2), [
    { line: 1, text: 'Alpha' },
    { line: 2, text: 'beta ALPHA' },
  ])
  assert.deepEqual(matchLines('x\n(a.*)\ny', '(A.*)'), [{ line: 2, text: '(a.*)' }])
  assert.equal(matchLines(Array(9).fill('稿件').join('\n'), '稿件').length, 5)
  assert.deepEqual(matchLines('没有', '稿件'), [])
})

test('search：在项目里用 desktop.fs 读文本类文件，跳过大文件、二进制与不搜的类型；不能搜根目录', async () => {
  const roots = await workspaceRoots()
  withStat()
  t.file(`${ROOT}/示例项目/大.md`, `${'a'.repeat(1_100_000)}\n正文`)
  t.file(`${ROOT}/示例项目/二进制.txt`, '正文\u0000')
  t.file(`${ROOT}/示例项目/node_modules/x.md`, '正文')
  t.file(`${ROOT}/示例项目/笔记.docx`, '正文')
  const out = await searchText('正文', '示例项目', roots)
  assert.equal(
    out,
    [
      '在 示例项目 里搜索「正文」：',
      '示例项目/docs/a.md:2:正文',
      '（跳过了 1 个大于 1 MB 的文件）',
      `（遍历时有 1 个问题，第一个：读不到 示例项目/私有：EACCES: ${ROOT}/示例项目/私有）`,
    ].join('\n'),
  )
  assert.ok(t.spawns.every((c) => c.file !== '/usr/bin/grep'))
  assert.match(await searchText('EXPORT', '示例项目', roots), /\n示例项目\/main\.ts:1:export \{\}/)
  assert.match(
    await searchText('无', '示例项目/docs', roots),
    /^在 示例项目\/docs 里没有找到「无」$/,
  )
  assert.match(await searchText('组会', '链接项目', roots), /^在 链接项目 里没有找到「组会」/)
  for (const bad of ['', '.', '~/Documents/Projects'])
    await assert.rejects(() => searchText('无', bad, roots), /搜索要限定在一个项目或目录里/, bad)
  await assert.rejects(() => searchText('无', '示例项目/main.ts', roots), /不是目录/)
  await assert.rejects(() => searchText('  ', '示例项目', roots), /不能为空/)
  for (const k of ['大.md', '二进制.txt', 'node_modules/x.md', '笔记.docx'])
    t.files.delete(`${ROOT}/示例项目/${k}`)
  t.onSpawn = () => ({})
})

test('git：log 带评估范围；show 校验哈希与路径；不是仓库时说明', async () => {
  const roots = await workspaceRoots()
  t.onSpawn = () => ({ stdout: 'abc1234 2026-12-01 10:00 写方法\n 1 file changed' })
  const out = await gitLog(
    '示例项目',
    { fromMs: 1_764_000_000_000, toMs: 1_764_600_000_000 },
    roots,
  )
  assert.match(out, /^示例项目 的提交：\nabc1234/)
  const args = last().args
  assert.deepEqual(args.slice(0, 2), ['-C', `${ROOT}/示例项目`])
  assert.ok(args.includes('--since=@1764000000') && args.includes('--until=@1764600000'))
  assert.ok(args.includes('--no-ext-diff') && args.includes('--no-textconv'))
  assert.equal(
    await gitShow('示例项目', 'abc1234', 'docs/a.md', roots),
    'abc1234 2026-12-01 10:00 写方法\n 1 file changed',
  )
  t.onSpawn = () => ({})
  assert.equal(
    await gitShow('示例项目', 'abc1234', 'docs/a.md', roots),
    '提交 abc1234 没有改动 docs/a.md',
  )
  t.onSpawn = () => ({ stdout: 'x' })
  assert.deepEqual(last().args.slice(-3), ['abc1234', '--', 'docs/a.md'])
  await assert.rejects(() => gitShow('示例项目', 'HEAD;rm', undefined, roots), /十六进制/)
  await assert.rejects(() => gitShow('示例项目', 'abc1234', '--output=x', roots), /相对路径/)
  await assert.rejects(() => gitShow('示例项目', 'abc1234', '/etc/passwd', roots), /相对路径/)
  t.onSpawn = () => ({ stderr: 'fatal: not a git repository', code: 128 })
  await assert.rejects(() => gitLog('计划', { fromMs: 0, toMs: 1 }, roots), /不是 git 仓库/)
  t.onSpawn = () => ({
    stderr: `fatal: cannot open '${ROOT}/计划/.git': Operation not permitted`,
    code: 128,
  })
  await assert.rejects(
    () => gitLog('计划', { fromMs: 0, toMs: 1 }, roots),
    /git 没有读取这个目录的权限/,
  )
  t.onSpawn = () => ({})
})

test('statBatches：每批按 UTF-8 字节累计（每个参数加 1）不超过上限', () => {
  assert.deepEqual(statBatches(['/a/1', '/a/2', '/a/3'], 10), [['/a/1', '/a/2'], ['/a/3']])
  assert.deepEqual(statBatches(['/稿件', '/b'], 8), [['/稿件'], ['/b']])
  assert.deepEqual(statBatches(['/很长的路径名'], 4), [['/很长的路径名']])
  assert.deepEqual(statBatches([]), [])
  const many = Array.from({ length: 5000 }, (_, i) => `${ROOT}/示例项目/目录/文件${i}.md`)
  const batches = statBatches(many)
  assert.deepEqual(batches.flat(), many)
  for (const b of batches)
    assert.ok(b.reduce((n, p) => n + new TextEncoder().encode(p).length + 1, 0) <= 200_000)
})

test('statFiles：文件已被删除时不算问题，其他错误记为问题', async () => {
  withStat()
  const got = await statFiles([`${ROOT}/示例项目/main.ts`, `${ROOT}/示例项目/已删除.md`])
  assert.deepEqual(
    got.stats.map((f) => [f.path, f.size]),
    [[`${ROOT}/示例项目/main.ts`, 9]],
  )
  assert.deepEqual(got.problems, [])
  assert.deepEqual(last().args.slice(0, 3), ['-f', '%m%t%z%t%N', '--'])
  t.onSpawn = () => ({ stderr: 'stat: /x: Operation not permitted\n', code: 1 })
  assert.deepEqual((await statFiles(['/x'])).problems, [
    '取元数据失败：stat: /x: Operation not permitted',
  ])
  t.onSpawn = () => ({})
})

test('walkFiles：含 .git 目录、文件或链接的目录记为仓库根，.git 不进入，也不算文件', async () => {
  const W = '/Users/me/遍历'
  t.dir(`${W}/项目/.git/objects`)
    .file(`${W}/项目/.git/HEAD`, 'ref')
    .file(`${W}/项目/a.md`, 'a')
    .file(`${W}/项目/app/.git`, 'gitdir: ../.git/worktrees/app')
    .file(`${W}/项目/app/b.ts`, 'b')
    .link(`${W}/项目/web/.git`, '/Users/me/别处/.git')
    .dir(`${W}/项目/node_modules/包/.git`)
  const got = await walkFiles(W, (p) => p.slice(W.length + 1))
  assert.deepEqual(got.repos.sort(), [`${W}/项目`, `${W}/项目/app`, `${W}/项目/web`])
  assert.deepEqual(got.files.sort(), [`${W}/项目/a.md`, `${W}/项目/app/b.ts`])
  assert.deepEqual(got.problems, [])
  for (const k of [...t.files.keys()]) if (k.startsWith(`${W}/`)) t.files.delete(k)
  for (const k of [...t.dirs]) if (k.startsWith(`${W}/`) || k === W) t.dirs.delete(k)
  t.links.delete(`${W}/项目/web/.git`)
})

test('isRepoRoot：.git 是目录时是仓库；是文件时 gitdir 指向的目录要存在；链接指向不存在的位置时不是', async () => {
  const R = '/Users/me/仓库判断'
  t.dir(`${R}/主/.git/worktrees/树`)
    .file(`${R}/树/.git`, 'gitdir: ../主/.git/worktrees/树\n')
    .file(`${R}/绝对/.git`, `gitdir: ${R}/主/.git/worktrees/树`)
    .file(`${R}/失效/.git`, 'gitdir: ../主/.git/modules/没有\n')
    .file(`${R}/无内容/.git`, '')
    .link(`${R}/断链/.git`, `${R}/别处/.git`)
  assert.equal(await isRepoRoot(`${R}/主`), true)
  assert.equal(await isRepoRoot(`${R}/树`), true)
  assert.equal(await isRepoRoot(`${R}/绝对`), true)
  assert.equal(await isRepoRoot(`${R}/失效`), false)
  assert.equal(await isRepoRoot(`${R}/无内容`), false)
  assert.equal(await isRepoRoot(`${R}/断链`), false)
  for (const k of [...t.files.keys()]) if (k.startsWith(`${R}/`)) t.files.delete(k)
  for (const k of [...t.dirs]) if (k.startsWith(`${R}/`) || k === R) t.dirs.delete(k)
  t.links.delete(`${R}/断链/.git`)
})

test('改动扫描：用 desktop.fs 遍历根目录与链接，不跟随下层链接，按修改时间过滤后分组；找到嵌套的仓库并按仓库读提交', async () => {
  const roots = await workspaceRoots()
  const M = 1_764_800_100_000
  t.file(`${ROOT}/示例项目/新.py`, 'x', M)
    .file(`${ROOT}/根.md`, '根', M)
    .file(`${CLOUD}/周报.md`, '周报', M)
    .file(`${ROOT}/示例项目/node_modules/x.js`, '', M)
    .file(`${ROOT}/示例项目/~$稿件.docx`, '', M)
    .file('/Users/me/.ssh/new', 'x', M)
    .file(`${ROOT}/示例项目/app/.git`, 'gitdir: ../.git/worktrees/app')
    .dir(`${ROOT}/示例项目/.git/worktrees/app`)
    // 子模块的 .git 文件指向已经不在的目录：不算仓库，也不算问题。
    .file(`${ROOT}/示例项目/vendor/lib/.git`, 'gitdir: ../../.git/modules/lib\n')
    .dir(`${CLOUD}/代码/.git`)
  t.spawns.length = 0
  withStat((c) =>
    c.file === '/usr/bin/git'
      ? c.args[1] === `${ROOT}/示例项目`
        ? { stdout: '12-01 abc1234 写方法\n12-02 def5678 改图\n' }
        : c.args[1] === `${ROOT}/示例项目/app`
          ? { stdout: '12-03 0123abc 加页面\n' }
          : { stderr: 'fatal: Operation not permitted\n', code: 128 }
      : {},
  )
  const scan = await scanChanges(1_764_750_000_000, roots)
  assert.ok(t.spawns.every((c) => c.file !== '/usr/bin/find'))
  assert.deepEqual(
    scan.changes.projects.map((p) => [p.name, p.changed]),
    [
      ['示例项目', 2],
      ['链接项目', 1],
    ],
  )
  assert.deepEqual(
    scan.changes.projects[0].docs.map((d) => d.path),
    ['docs/a.md'],
  )
  assert.deepEqual(
    scan.changes.rootFiles.map((f) => f.path),
    ['根.md'],
  )
  assert.deepEqual(scan.changes.unchanged, ['计划', 'achieved/旧项目'])
  assert.deepEqual(scan.problems, [`读不到 示例项目/私有：EACCES: ${ROOT}/示例项目/私有`])
  assert.deepEqual(scan.repos, ['链接项目/代码', '示例项目', '示例项目/app'])

  const commits = await repoCommits(0, scan.repos, roots)
  assert.deepEqual(commits, {
    示例项目: { ok: true, total: 2, lines: ['12-01 abc1234 写方法', '12-02 def5678 改图'] },
    '示例项目/app': { ok: true, total: 1, lines: ['12-03 0123abc 加页面'] },
    '链接项目/代码': {
      ok: false,
      reason: 'git 没有读取这个目录的权限（Claude 桌面应用启动的程序读不到受保护的目录）',
    },
  })
  assert.deepEqual(
    t.spawns
      .filter((c) => c.file === '/usr/bin/git')
      .map((c) => c.args[1])
      .sort(),
    [`${ROOT}/示例项目`, `${ROOT}/示例项目/app`, `${ROOT}/链接项目/代码`],
  )
  t.spawns.length = 0
  assert.deepEqual(await repoCommits(0, ['.'], roots), {
    '.': {
      ok: false,
      reason: 'git 没有读取这个目录的权限（Claude 桌面应用启动的程序读不到受保护的目录）',
    },
  })
  assert.equal(t.spawns[0].args[1], ROOT)
  for (const k of [
    `${ROOT}/示例项目/新.py`,
    `${ROOT}/根.md`,
    `${CLOUD}/周报.md`,
    `${ROOT}/示例项目/node_modules/x.js`,
    `${ROOT}/示例项目/~$稿件.docx`,
    '/Users/me/.ssh/new',
    `${ROOT}/示例项目/app/.git`,
    `${ROOT}/示例项目/vendor/lib/.git`,
  ])
    t.files.delete(k)
  for (const d of ['vendor/lib', 'vendor', '.git/worktrees/app', '.git/worktrees'])
    t.dirs.delete(`${ROOT}/示例项目/${d}`)
  t.dirs.delete(`${CLOUD}/代码/.git`)
  t.dirs.delete(`${CLOUD}/代码`)
  t.onSpawn = () => ({})
})

test('申请计划目录：自动找到唯一的一个，只读当前状态，不读 AGENTS.md 与周报；有多个时不读；设置里的目录没有当前状态时报错', async () => {
  const roots = await workspaceRoots()
  const plan = await readPlanFolder(undefined, roots)
  // 目录里有 AGENTS.md 与 reviews/ 的周报，结果里都不出现。
  assert.ok(t.files.has(`${ROOT}/计划/AGENTS.md`))
  assert.deepEqual(plan, {
    kind: 'found',
    name: '计划',
    state: '# 当前状态\n每周 18 小时',
    stateModifiedMs: 1_764_700_000_000,
  })
  t.file(`${ROOT}/示例项目/当前状态.md`, '另一个')
  assert.deepEqual(await readPlanFolder(undefined, roots), { kind: 'ambiguous', candidates: 2 })
  assert.equal((await readPlanFolder('~/Documents/Projects/计划', roots)).kind, 'found')
  await assert.rejects(
    () => readPlanFolder('~/Documents/Projects/achieved/旧项目', roots),
    /没有 当前状态\.md/,
  )
  t.files.delete(`${ROOT}/示例项目/当前状态.md`)
  t.files.delete(`${ROOT}/计划/当前状态.md`)
  assert.deepEqual(await readPlanFolder(undefined, roots), { kind: 'none' })
})
