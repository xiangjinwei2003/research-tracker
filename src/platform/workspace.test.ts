import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setDesktop } from './desktop'
import { TestDesktop, type SpawnCall } from './testDesktop'
import {
  gitLog,
  gitShow,
  listDir,
  listProjects,
  projectCommits,
  projectOfPath,
  readDocument,
  readPlanFolder,
  resolveWorkspacePath,
  scanChanges,
  searchText,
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
setDesktop(t.desktop())

const last = (): SpawnCall => t.spawns[t.spawns.length - 1]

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

test('read_file：docx 用 textutil，pdf 用 pdftotext 取前 30 页，pptx 用 unzip 逐页取文字', async () => {
  const roots = await workspaceRoots()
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
  assert.match(await readDocument('示例项目/稿件.docx', 0, roots), /类型：docx.*\n稿件正文$/)
  assert.deepEqual(last(), {
    file: '/usr/bin/textutil',
    args: ['-convert', 'txt', '-stdout', `${ROOT}/示例项目/稿件.docx`],
  })
  assert.match(await readDocument('示例项目/报告.pdf', 0, roots), /只取前 30 页\n论文正文$/)
  assert.deepEqual(last().args, ['-l', '30', '-enc', 'UTF-8', `${ROOT}/示例项目/报告.pdf`, '-'])
  assert.match(
    await readDocument('链接项目/组会.pptx', 0, roots),
    /\n第 1 页\n题目\n\n第 2 页\n方法$/,
  )
  t.onSpawn = () => ({})
})

test('search：grep 按字面、跳过目录，结果路径改为相对工作区；没有结果时写明', async () => {
  const roots = await workspaceRoots()
  t.onSpawn = () => ({ stdout: `${ROOT}/示例项目/docs/a.md:2:正文\n` })
  assert.equal(
    await searchText('-正文', '示例项目', roots),
    '在 示例项目 里搜索「-正文」：\n示例项目/docs/a.md:2:正文',
  )
  const args = last().args
  assert.equal(last().file, '/usr/bin/grep')
  assert.ok(args.includes('--exclude-dir=node_modules') && args.includes('--exclude=~$*'))
  assert.deepEqual(args.slice(-4), ['-e', '-正文', '--', `${ROOT}/示例项目`])
  t.onSpawn = () => ({ code: 1 })
  assert.equal(await searchText('无', '', roots), '在 . 里没有找到「无」')
  await assert.rejects(() => searchText('  ', '', roots), /不能为空/)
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
  t.onSpawn = () => ({})
})

test('改动扫描：根目录与链接各运行一次 find，按项目分组；提交只读是仓库的项目', async () => {
  const roots = await workspaceRoots()
  t.spawns.length = 0
  t.onSpawn = (c) => {
    if (c.file === '/usr/bin/find' && c.args[1] === ROOT)
      return {
        stdout: [
          `1764800000\t10\t${ROOT}/示例项目/docs/a.md`,
          `1764800100\t10\t${ROOT}/示例项目/main.ts`,
          `1764800200\t10\t${ROOT}/README.md`,
          '',
        ].join('\n'),
        stderr: `find: ${ROOT}/受保护: Permission denied\n`,
        code: 1,
      }
    if (c.file === '/usr/bin/find')
      return { stdout: `1764800300\t2048\t${ROOT}/链接项目/组会.pptx\n` }
    return { stdout: '12-01 abc1234 写方法\n12-02 def5678 改图\n' }
  }
  const scan = await scanChanges(Date.now() - 7 * 24 * 3600_000, roots)
  const finds = t.spawns.filter((s) => s.file === '/usr/bin/find')
  assert.deepEqual(
    finds.map((f) => f.args.slice(0, 2)),
    [
      ['-H', ROOT],
      ['-H', `${ROOT}/链接项目`],
    ],
  )
  assert.ok(finds[0].args.includes('-10080') || finds[0].args.includes('-10081'))
  assert.deepEqual(
    scan.changes.projects.map((p) => [p.name, p.changed]),
    [
      ['示例项目', 2],
      ['链接项目', 1],
    ],
  )
  assert.deepEqual(
    scan.changes.rootFiles.map((f) => f.path),
    ['README.md'],
  )
  assert.deepEqual(scan.changes.unchanged, ['计划', 'achieved/旧项目'])
  assert.deepEqual(scan.errors, [`find: ${ROOT}/受保护: Permission denied`])

  const commits = await projectCommits(0, await listProjects(roots), roots)
  assert.deepEqual(commits, {
    示例项目: { ok: true, total: 2, lines: ['12-01 abc1234 写方法', '12-02 def5678 改图'] },
  })
  t.onSpawn = () => ({})
})

test('申请计划目录：自动找到唯一的一个；有多个时不读；设置里的目录没有当前状态时报错', async () => {
  const roots = await workspaceRoots()
  const plan = await readPlanFolder(undefined, roots)
  assert.deepEqual(plan, {
    kind: 'found',
    name: '计划',
    agents: true,
    role: '## 角色\n严格',
    state: '# 当前状态\n每周 18 小时',
    stateModifiedMs: 1_764_700_000_000,
    review: { name: '2026-11-22.md', text: '新周报' },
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
