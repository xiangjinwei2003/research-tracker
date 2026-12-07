import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lastSevenDays, weekDigest } from './weekDigest'
import {
  CUT,
  SECTION_LIMITS,
  clipChars,
  evidenceCounts,
  evidenceProblems,
  evidenceSections,
  formatEvidence,
  planSection,
  type Evidence,
} from './mentorEvidence'
import type { MentorReview } from '@/data/types'
import type { PlanFolder } from '@/platform/workspace'

const NOW = new Date(2026, 11, 4, 16, 0)
const range = lastSevenDays(NOW)

const review = (id: string, verdict: string, extra: Partial<MentorReview> = {}): MentorReview => ({
  id,
  createdAt: new Date(2026, 10, 27, 16).toISOString(),
  from: new Date(2026, 10, 20, 16).toISOString(),
  model: null,
  tier: 'complex',
  sources: { planDir: null, reads: [], problems: [] },
  result: {
    status: '偏离',
    verdict,
    issues: [],
    next: [{ task: '写引言', deliverable: '初稿', hours: 6 }],
    checks: [],
    learning: '',
    projects: [],
    gaps: [],
    questions: [],
  },
  thread: [],
  ...extra,
})

const evidence = (over: Partial<Evidence> = {}): Evidence => ({
  now: NOW,
  from: range.start,
  plan: {
    kind: 'found',
    name: '计划',
    agents: true,
    role: '## 角色\n严格',
    state: '# 当前状态\n每周 18 小时',
    stateModifiedMs: new Date(2026, 10, 30).getTime(),
    review: null,
  },
  reviews: [],
  tracker: { digest: weekDigest([], [], [], range), due: [], notes: { count: 0, sent: [] } },
  scan: {
    projects: ['示例项目', '工具项目', '空项目'],
    repos: ['工具项目', '示例项目', '空项目'],
    changes: {
      projects: [
        {
          name: '示例项目',
          changed: 3,
          docs: [
            { path: 'docs/稿件.docx', mtimeMs: new Date(2026, 11, 2, 9, 5).getTime(), size: 20480 },
          ],
          docsTotal: 1,
          others: [{ ext: 'py', count: 2 }],
        },
      ],
      rootFiles: [],
      unchanged: ['工具项目', '空项目'],
    },
    problems: [],
  },
  commits: {
    示例项目: { ok: true, total: 2, lines: ['12-01 abc1234 写方法', '12-02 def5678 改图'] },
    工具项目: {
      ok: true,
      total: 35,
      lines: Array.from({ length: 30 }, (_, i) => `12-0${(i % 3) + 1} h${i} 提交`),
    },
    空项目: { ok: true, total: 0, lines: [] },
  },
  sessions: [
    {
      id: '11111111-1111-4111-8111-111111111111',
      project: '示例项目',
      title: null,
      firstAt: new Date(2026, 11, 1, 10).getTime(),
      count: 4,
      first: '读一下\n这份稿件'.padEnd(200, '。'),
    },
  ],
  ...over,
})

test('索引按第 3.2 节的顺序分五节，每节以「## 」开头', () => {
  const sections = evidenceSections(evidence())
  assert.deepEqual(
    sections.map((s) => s.split('\n')[0]),
    [
      '## 申请计划',
      '## 上次评估',
      '## Research Tracker 记录',
      '## 工作区改动',
      '## Claude Code 会话',
    ],
  )
  assert.equal(formatEvidence(evidence()), sections.join('\n\n'))
})

test('申请计划：角色、当前状态与修改日期、最新周报；没有或有多个候选时写明', () => {
  const found = evidence().plan as Extract<PlanFolder, { kind: 'found' }>
  const text = planSection(found)
  assert.ok(text.includes('### 当前状态.md（最后修改 2026年11月30日）\n# 当前状态\n每周 18 小时'))
  assert.ok(text.endsWith('### 最新周报\n没有'))
  assert.match(planSection({ kind: 'none' }), /没有申请计划/)
  assert.match(planSection({ kind: 'ambiguous', candidates: 2 }), /有 2 个含 当前状态\.md 的目录/)
  const noRole = planSection({ ...found, role: null })
  assert.match(noRole, /AGENTS\.md 里没有「## 角色」一节/)
  const long = planSection({ ...found, state: '字'.repeat(7000) })
  assert.ok(long.includes(`${'字'.repeat(SECTION_LIMITS.state)}\n${CUT}`))
})

test('上次评估：结果 JSON、之后的对话；更早的评估每条一行，最多 8 条', () => {
  const reviews = [
    review('r0', '最新', {
      thread: [{ role: 'user', text: '我在考试', at: new Date(2026, 10, 28, 9).toISOString() }],
    }),
    ...Array.from({ length: 10 }, (_, i) => review(`r${i + 1}`, `更早 ${i + 1}`)),
  ]
  const text = evidenceSections(evidence({ reviews }))[1]
  assert.ok(text.includes('评估范围：11月20日 至 11月27日'))
  assert.ok(text.includes(JSON.stringify(reviews[0].result)))
  assert.ok(text.includes('[我 11月28日 09:00] 我在考试'))
  assert.equal((text.match(/^11月27日 偏离 更早/gm) ?? []).length, 8)
  assert.match(evidenceSections(evidence())[1], /没有上次评估/)
})

test('上次评估：更早的对话里用户说过的话，新的在前，不含最新一条评估与导师的发言，限 3,000 字', () => {
  const turn = (role: 'user' | 'mentor', text: string, d: number, h: number) => ({
    role,
    text,
    at: new Date(2026, 10, d, h).toISOString(),
  })
  const reviews = [
    review('r0', '最新', { thread: [turn('user', '最新的回复', 28, 9)] }),
    review('r1', '上一次', {
      thread: [turn('user', '我下周要考试', 21, 9), turn('mentor', '导师的回答', 21, 10)],
    }),
    review('r2', '更早', { thread: [turn('user', '这个项目已经停了', 14, 20)] }),
  ]
  const text = evidenceSections(evidence({ reviews }))[1]
  const at = text.indexOf('更早的对话里用户说过的话：')
  assert.ok(at > text.indexOf('之后的对话：') && at < text.indexOf('更早的评估：'))
  assert.ok(
    text.includes(
      '更早的对话里用户说过的话：\n[11月21日 09:00] 我下周要考试\n[11月14日 20:00] 这个项目已经停了\n更早的评估：',
    ),
  )
  assert.ok(!text.slice(at).includes('最新的回复') && !text.includes('导师的回答'))
  const long = [
    reviews[0],
    review('r1', '上一次', { thread: [turn('user', '字'.repeat(4000), 21, 9)] }),
  ]
  const clipped = evidenceSections(evidence({ reviews: long }))[1]
  assert.ok(clipped.includes(`${'字'.repeat(3000 - '[11月21日 09:00] '.length)}\n${CUT}`))
  const none = evidenceSections(evidence({ reviews: [reviews[0], review('r1', '上一次')] }))[1]
  assert.ok(!none.includes('更早的对话里用户说过的话'))
})

test('工作区改动：项目的改动与提交，只有提交的项目也列出，没有改动的项目一行；计数', () => {
  const text = evidenceSections(evidence())[3]
  assert.ok(text.includes('项目 3 个，有改动的 2 个，改动文件 3 个；git 仓库 3 个，提交 37 次。'))
  assert.ok(
    text.includes(
      '### 示例项目：改动文件 3 个，提交 2 次\n文档：\n- docs/稿件.docx  12-2 09:05  20 KB\n其他文件：py 2\n提交：\n- 12-01 abc1234 写方法',
    ),
  )
  assert.ok(text.includes('### 工具项目：改动文件 0 个，提交 35 次'))
  assert.ok(text.includes('（另有 5 条提交）'))
  assert.ok(text.endsWith('没有改动的项目：空项目'))
  assert.deepEqual(evidenceCounts(evidence()), { changedFiles: 3, commits: 37, sessions: 1 })
})

test('工作区改动：嵌套仓库归到所在项目，写仓库路径；不属于项目的仓库单列；读取失败带路径', () => {
  const e = evidence({
    scan: {
      ...evidence().scan,
      repos: ['.', '其他目录/工具', '示例项目', '示例项目/app', '示例项目/web', '空项目/子仓库'],
    },
    commits: {
      '.': { ok: true, total: 1, lines: ['12-03 aaa1111 根目录的提交'] },
      '其他目录/工具': { ok: true, total: 0, lines: [] },
      示例项目: { ok: true, total: 2, lines: ['12-01 abc1234 写方法', '12-02 def5678 改图'] },
      '示例项目/app': { ok: true, total: 3, lines: ['12-03 bbb2222 加页面'] },
      '示例项目/web': { ok: false, reason: 'git 出错：坏了' },
      '空项目/子仓库': { ok: true, total: 4, lines: ['12-04 ccc3333 子仓库的提交'] },
    },
  })
  const text = evidenceSections(e)[3]
  assert.ok(text.includes('git 仓库 6 个，提交 10 次。'))
  assert.ok(
    text.includes(
      [
        '其他文件：py 2',
        '提交：',
        '- 12-01 abc1234 写方法',
        '- 12-02 def5678 改图',
        '提交（示例项目/app）：',
        '- 12-03 bbb2222 加页面',
        '（另有 2 条提交）',
        '提交（示例项目/web）：读取失败，git 出错：坏了',
      ].join('\n'),
    ),
  )
  assert.ok(text.includes('### 示例项目：改动文件 3 个，提交 5 次'))
  assert.ok(
    text.includes('### 空项目：改动文件 0 个，提交 4 次\n提交（空项目/子仓库）：\n- 12-04 ccc3333'),
  )
  assert.ok(
    text.includes('### 不属于任何项目的仓库：提交 1 次\n提交（.）：\n- 12-03 aaa1111 根目录的提交'),
  )
  assert.ok(!text.includes('其他目录/工具'))
  assert.ok(text.endsWith('没有改动的项目：工具项目'))
  assert.equal(evidenceCounts(e).commits, 10)
  assert.deepEqual(evidenceProblems(e), ['示例项目/web 的提交读取失败：git 出错：坏了'])
  const root = evidence({
    scan: { ...evidence().scan, repos: ['.'] },
    commits: { '.': { ok: false, reason: '没有权限' } },
  })
  assert.deepEqual(evidenceProblems(root), ['工作区根目录的提交读取失败：没有权限'])
})

test('会话：按项目分组，日期、标题、输入次数、id，第一条输入前 160 字并去掉换行', () => {
  const text = evidenceSections(evidence())[4]
  assert.ok(
    text.startsWith(
      '## Claude Code 会话\n这 7 天有用户输入的会话 1 个。\n### 示例项目（1 个）\n- 12月1日 无标题（输入 4 次）id：11111111-1111-4111-8111-111111111111\n  第一条：读一下 这份稿件',
    ),
  )
  assert.ok(text.endsWith('……'))
})

test('clipChars：超过上限截断并写「（以下截断）」', () => {
  assert.equal(clipChars('abc', 3), 'abc')
  assert.equal(clipChars('abcd', 3), `abc\n${CUT}`)
})
