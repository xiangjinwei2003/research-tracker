import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  sanitizeColor,
  respreadAutoColors,
  migrateProjectColors,
  normalizeProject,
  normalizeState,
  normalizeSession,
  normalizeActiveTimer,
  importJSON,
  exportJSON,
  migrateAnalyses,
  normalizeReviews,
  SCHEMA_VERSION,
} from './normalize'
import {
  PROJECT_COLOR_PRESETS,
  LEGACY_PROJECT_COLOR_PRESETS,
  OKLCH_PROJECT_COLOR_PRESETS,
  defaultStages,
} from './types'

test('sanitizeColor keeps oklch and hex, drops url()', () => {
  assert.equal(sanitizeColor('oklch(0.72 0.15 264)'), 'oklch(0.72 0.15 264)')
  assert.equal(sanitizeColor('#abc'), '#abc')
  assert.equal(
    sanitizeColor('url(https://attacker.example/p.png)', 'oklch(0.7 0.02 250)'),
    'oklch(0.7 0.02 250)',
  )
  assert.equal(sanitizeColor('red'), 'red')
  assert.equal(sanitizeColor('#fff url/**/(https://attacker.example/p.png)', ''), '')
})

test('respreadAutoColors rewrites only the old auto slot at that index', () => {
  const stages = defaultStages()
  const dummy = {
    ...normalizeProject({ title: 'a', stage: stages[0].id, stages }),
    color: PROJECT_COLOR_PRESETS[3],
  }
  const autoOldSlot = {
    ...normalizeProject({ title: 'b', stage: stages[0].id, stages }),
    color: LEGACY_PROJECT_COLOR_PRESETS[1],
  }
  const pickedIndigo = {
    ...normalizeProject({ title: 'c', stage: stages[0].id, stages }),
    color: PROJECT_COLOR_PRESETS[0],
  }
  const rewritten = respreadAutoColors([dummy, autoOldSlot])
  assert.equal(rewritten[1].color, PROJECT_COLOR_PRESETS[1])
  const kept = respreadAutoColors([dummy, pickedIndigo])
  assert.equal(kept[1].color, PROJECT_COLOR_PRESETS[0])
})

test('版本 11 之前的 oklch 预设色按下标换成 Radix 第 9 阶，其他颜色不动', () => {
  const stages = defaultStages()
  const base = normalizeProject({ title: 'a', stage: stages[0].id, stages })
  const oldPlum = { ...base, color: OKLCH_PROJECT_COLOR_PRESETS[3] }
  const custom = { ...base, color: '#123456' }
  const [a, b] = migrateProjectColors([oldPlum, custom], 10)
  assert.equal(a.color, PROJECT_COLOR_PRESETS[3])
  assert.equal(a.color, '#ab4aba')
  assert.equal(b.color, '#123456')
  assert.equal(migrateProjectColors([oldPlum], 11)[0].color, OKLCH_PROJECT_COLOR_PRESETS[3])
})

test('normalizeProject maps milestones to todos and drops startDate', () => {
  const p = normalizeProject({
    title: 'legacy',
    milestones: [{ title: 'm1', startDate: '2020-01-01', endDate: '2020-02-01' }],
  })
  assert.equal(p.todos.length, 1)
  assert.equal(p.todos[0].title, 'm1')
  assert.equal(p.todos[0].endDate, '2020-02-01')
  assert.equal('startDate' in p.todos[0], false)
})

test('normalizeProject drops the old 近期重点 pin from todos', () => {
  const p = normalizeProject({
    title: 'x',
    todos: [{ title: 't', endDate: '', inWeek: true, pending: true }],
  })
  assert.equal('inWeek' in p.todos[0], false)
  assert.equal(p.todos[0].pending, true)
})

test('normalizeProject heals null todos and empty collaborators', () => {
  const p = normalizeProject({ title: 'x', todos: [null], collaborators: [{}] })
  assert.equal(p.todos.length, 1)
  assert.equal(typeof p.todos[0].id, 'string')
  assert.equal(p.collaborators.length, 1)
  assert.equal(p.collaborators[0].role, 'coauthor')
})

test('normalizeProject rejects a url() color', () => {
  const p = normalizeProject({ title: 'x', color: 'url(https://attacker.example/p.png)' })
  assert.equal(p.color, '')
})

test('importJSON accepts a persist envelope', () => {
  const text = JSON.stringify({
    state: {
      projects: [
        {
          title: 'from-envelope',
          stage: 'literature',
          stages: defaultStages(),
          todos: [],
          collaborators: [],
        },
      ],
      version: 7,
    },
    version: 7,
  })
  const state = importJSON(text)
  assert.equal(state.projects[0].title, 'from-envelope')
})

test('importJSON requires projects, converts old preset colors by value and does not respread', () => {
  assert.throws(() => importJSON('{}'))
  const text = JSON.stringify({
    projects: [
      {
        title: 'pad',
        color: PROJECT_COLOR_PRESETS[3],
        stage: 'literature',
        stages: defaultStages(),
        todos: [],
        collaborators: [],
      },
      {
        title: 'p',
        color: LEGACY_PROJECT_COLOR_PRESETS[1],
        stage: 'literature',
        stages: defaultStages(),
        todos: [],
        collaborators: [],
      },
    ],
    version: 5,
  })
  const state = importJSON(text)
  // 旧的蓝色换成 Radix 的蓝色，色相不变；没有按下标改成第 1 个预设色。
  const blue = OKLCH_PROJECT_COLOR_PRESETS.indexOf(LEGACY_PROJECT_COLOR_PRESETS[1])
  assert.equal(state.projects[1].color, PROJECT_COLOR_PRESETS[blue])
  assert.notEqual(state.projects[1].color, PROJECT_COLOR_PRESETS[1])
  assert.equal(state.version, 5)
})

test('normalizeSession drops an instant Date cannot represent', () => {
  const tooBig = 8_640_000_000_000_001
  assert.equal(
    normalizeSession({ startedAt: tooBig, endedAt: tooBig + 60_000, plannedMin: 1 }),
    null,
  )
  assert.equal(normalizeActiveTimer({ startedAt: tooBig, plannedMin: 30 }), null)
  const kept = normalizeSession({
    startedAt: 1_700_000_000_000,
    endedAt: 1_700_000_060_000,
    plannedMin: 1,
  })
  assert.equal(kept?.startedAt, 1_700_000_000_000)
})

test('exportJSON round trip keeps known fields and drops unknown ones', () => {
  const incoming = JSON.stringify({
    projects: [
      {
        title: 'keep',
        extra: 'nope',
        stage: 'literature',
        stages: defaultStages(),
        todos: [],
        collaborators: [],
      },
    ],
    sessions: [{ id: 'bad' }],
  })
  const state = importJSON(incoming)
  const back = JSON.parse(exportJSON(state)) as {
    projects: { extra?: string }[]
    sessions: unknown[]
  }
  assert.equal(back.projects[0].extra, undefined)
  assert.equal(back.sessions.length, 0)
  assert.equal(SCHEMA_VERSION, 15)
})

test('normalizeState heals a blob with null projects as empty', () => {
  const s = normalizeState({ projects: null })
  assert.deepEqual(s.projects, [])
})

test('Schema 15：可以多选的标签迁移为一种状态，导出与再导入保留状态', () => {
  const status = (raw: object) => normalizeProject({ title: 'x', ...raw }).status
  assert.equal(status({ tags: ['active'] }), 'active')
  assert.equal(status({ tags: ['waiting'] }), 'waiting')
  assert.equal(status({ tags: ['active', 'waiting'] }), 'waiting')
  assert.equal(status({ tags: ['waiting', 'active', 'urgent'] }), 'urgent')
  assert.equal(status({ tags: ['casual'] }), 'active')
  assert.equal(status({}), 'active')
  assert.equal(status({ status: 'bogus', tags: ['waiting'] }), 'waiting')
  assert.equal(status({ status: 'active', tags: ['urgent'] }), 'active')

  const state = importJSON(
    JSON.stringify({ projects: [{ id: 'p', title: 'x', tags: ['waiting'] }], version: 14 }),
  )
  assert.equal('tags' in state.projects[0], false)
  assert.equal(importJSON(exportJSON(state)).projects[0].status, 'waiting')
})

test('Schema 13：版本小于 13 的补记从本地 0 点开始时标为 untimed，其他记录不变', () => {
  const midnight = new Date(2026, 10, 5).getTime()
  const evening = new Date(2026, 10, 5, 19, 0).getTime()
  const rec = (id: string, startedAt: number, manual: boolean) => ({
    id,
    plannedMin: 30,
    startedAt,
    endedAt: startedAt + 30 * 60_000,
    completed: true,
    ...(manual ? { manual: true } : {}),
  })
  const sessions = [
    rec('old', midnight, true),
    rec('timed', evening, true),
    rec('timer', midnight, false),
  ]
  const untimed = (st: { sessions: { id: string; untimed?: true }[] }) =>
    st.sessions.filter((s) => s.untimed).map((s) => s.id)
  assert.deepEqual(untimed(normalizeState({ projects: [], sessions, version: 12 })), ['old'])
  assert.deepEqual(untimed(importJSON(JSON.stringify({ projects: [], sessions, version: 12 }))), [
    'old',
  ])
  // 版本 13 起不再推断，只读字段本身
  assert.deepEqual(untimed(normalizeState({ projects: [], sessions, version: 13 })), [])
  const kept = normalizeState({
    projects: [],
    sessions: [
      { ...sessions[0], untimed: true },
      { ...sessions[2], untimed: true },
    ],
    version: 13,
  })
  assert.deepEqual(untimed(kept), ['old'])
})

test('normalizeSession keeps manual only when it is exactly true', () => {
  const base = {
    id: 'm',
    plannedMin: 30,
    startedAt: 1_000_000,
    endedAt: 2_800_000,
    completed: true,
  }
  assert.equal(normalizeSession({ ...base, manual: true })?.manual, true)
  assert.equal('manual' in (normalizeSession({ ...base, manual: 'yes' }) ?? {}), false)
  assert.equal('manual' in (normalizeSession(base) ?? {}), false)
  const withText = normalizeSession({ ...base, label: ' 英语 ', note: '  ' })
  assert.equal(withText?.label, '英语')
  assert.equal('note' in (withText ?? {}), false)
})

const legacyAnalysis = {
  id: 'a1',
  createdAt: '2026-11-25T16:00:00.000Z',
  weekStart: '2026-11-23',
  tier: 'default',
  sources: { review: '2026-11-22.md', scan: 'ok', commits: 2 },
  result: {
    summary: '投入集中在工具项目',
    plan: [
      { item: '示例项目', plannedHours: 8, actualHours: 3, status: '部分完成', note: '只写了方法' },
      { item: '英语', plannedHours: 4, actualHours: null, status: '扫描看不到', note: '' },
      { item: '其他', plannedHours: null, actualHours: null, status: '未确认', note: '' },
    ],
    projects: [{ name: '示例项目', update: '方法部分', comment: '先写结果' }],
    issues: [{ phenomenon: '并行项目多', impact: '稿件推进慢', suggestion: '停掉一个' }],
    questions: ['英语考试定在哪天？'],
  },
}

test('Schema 12：版本小于 12 的 analyses 迁移为 reviews，字段按设计对应，对照安排不迁移', () => {
  const state = normalizeState({
    projects: [],
    sessions: [],
    notes: [],
    analyses: [legacyAnalysis, { result: { plan: [] } }, 'x'],
    version: 11,
  })
  assert.equal(state.reviews.length, 1)
  const r = state.reviews[0]
  assert.equal(r.id, 'a1')
  assert.equal(r.createdAt, '2026-11-25T16:00:00.000Z')
  assert.equal(r.from, new Date(2026, 10, 23).toISOString())
  assert.equal(r.model, null)
  assert.equal(r.tier, 'default')
  assert.deepEqual(r.sources, { planDir: null, commits: 2, reads: [], problems: [] })
  assert.deepEqual(r.thread, [])
  assert.deepEqual(r.result, {
    status: null,
    verdict: '投入集中在工具项目',
    issues: [{ problem: '并行项目多', impact: '稿件推进慢', advice: '停掉一个' }],
    learning: '',
    gaps: [],
    known: [],
    questions: ['英语考试定在哪天？'],
  })
  // 没有 weekStart 时取 createdAt 往前 7 天
  const noWeek = migrateAnalyses([{ ...legacyAnalysis, weekStart: undefined }])[0]
  assert.equal(noWeek.from, '2026-11-18T16:00:00.000Z')
  // 版本 12 起不再读 analyses
  assert.deepEqual(
    normalizeState({ projects: [], analyses: [legacyAnalysis], version: 12 }).reviews,
    [],
  )
})

test('Schema 12：导入旧版本导出的文件时同样迁移；导出与再导入保留评估与对话', () => {
  const old = importJSON(JSON.stringify({ projects: [], analyses: [legacyAnalysis], version: 10 }))
  assert.equal(old.reviews[0].result.verdict, '投入集中在工具项目')
  const withThread = {
    ...old,
    reviews: [
      {
        ...old.reviews[0],
        thread: [{ role: 'user' as const, text: '我这周在考试', at: '2026-11-26T01:00:00.000Z' }],
      },
    ],
    version: SCHEMA_VERSION,
  }
  const back = importJSON(exportJSON(withThread))
  assert.deepEqual(back.reviews, withThread.reviews)
})

test('normalizeReviews：结果缺 verdict 的整条丢弃，状态只认取值之内的，下周、核对与下一步载入时去掉，最多 52 条', () => {
  const good = {
    id: 'r1',
    createdAt: '2026-12-04T08:00:00.000Z',
    from: '2026-11-27T08:00:00.000Z',
    model: 'claude-opus-5-5',
    tier: 'complex',
    sources: {
      planDir: '计划',
      changedFiles: 12,
      commits: 3,
      sessions: 5,
      reads: ['读取 a.md'],
      problems: ['读不到 示例项目/私有：EACCES'],
    },
    result: {
      status: '偏离',
      verdict: '判断',
      issues: [],
      next: [{ task: '写引言', deliverable: '初稿', hours: 6.25 }],
      checks: [
        { item: 'a', status: '完成', note: '' },
        { item: 'b', status: '扫描看不到', note: '' },
      ],
      learning: '',
      projects: [],
      gaps: [{ area: '英语', now: '新制 4.0', needed: 'iBT 79', next: '报名' }],
      known: [{ text: '稿件在等审稿结果', source: '你说的，12月4日' }],
      questions: [],
    },
    thread: [
      { role: 'mentor', text: '回答', at: '2026-12-04T09:00:00.000Z' },
      { role: 'system', text: '丢掉', at: '' },
    ],
  }
  const list = normalizeReviews([
    good,
    { ...good, result: { status: '偏离' } },
    ...Array.from({ length: 60 }, (_, i) => ({ ...good, id: `b${i}` })),
  ])
  assert.equal(list.length, 52)
  assert.equal(list[0].result.status, '偏离')
  assert.equal('next' in list[0].result, false)
  assert.equal('checks' in list[0].result, false)
  assert.deepEqual(list[0].result.gaps, [{ area: '英语', now: '新制 4.0', needed: 'iBT 79' }])
  assert.deepEqual(list[0].result.known, good.result.known)
  // 没有已知情况的旧评估为空数组
  const { known: _none, ...withoutKnown } = good.result
  assert.deepEqual(normalizeReviews([{ ...good, result: withoutKnown }])[0].result.known, [])
  assert.deepEqual(list[0].thread, [
    { role: 'mentor', text: '回答', at: '2026-12-04T09:00:00.000Z' },
  ])
  assert.deepEqual(list[0].sources, good.sources)
  const { problems: _omit, ...withoutProblems } = good.sources
  const early = normalizeReviews([{ ...good, sources: withoutProblems }])[0]
  assert.deepEqual(early.sources.problems, [])
  const many = normalizeReviews([
    {
      ...good,
      sources: { ...good.sources, problems: [...Array(25).fill('问'.repeat(300)), 3] },
    },
  ])[0]
  assert.equal(many.sources.problems.length, 20)
  assert.equal(many.sources.problems[0].length, 200)
  // 旧评估里的 projects 载入时去掉，其余字段不变
  const withProjects = normalizeReviews([
    {
      ...good,
      result: {
        ...good.result,
        projects: [{ name: '示例项目', done: '方法', comment: '先写结果' }],
      },
    },
  ])[0]
  assert.equal('projects' in withProjects.result, false)
  assert.deepEqual(withProjects, list[0])
  const weird = normalizeReviews([
    { ...good, model: '', result: { ...good.result, status: '还行' } },
  ])[0]
  assert.equal(weird.model, null)
  assert.equal(weird.result.status, null)
})

test('Schema 14：旧数据没有 inbox 时为空，导出与再导入保留未加入项目的任务', () => {
  assert.deepEqual(normalizeState({ projects: [], version: 13 }).inbox, [])
  const inbox = [
    { id: 'i1', title: '买牛奶', endDate: '2027-01-02', done: false, stage: '', pending: true },
  ]
  const state = importJSON(
    JSON.stringify({ projects: [], inbox: [{ ...inbox[0], extra: 1 }], version: 14 }),
  )
  assert.deepEqual(state.inbox, inbox)
  assert.deepEqual(importJSON(exportJSON(state)).inbox, inbox)
})
