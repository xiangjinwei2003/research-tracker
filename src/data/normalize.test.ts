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
  assert.equal(SCHEMA_VERSION, 11)
})

test('normalizeState heals a blob with null projects as empty', () => {
  const s = normalizeState({ projects: null })
  assert.deepEqual(s.projects, [])
})

test('normalizeProject keeps known tags in canonical order and drops the rest', () => {
  const p = normalizeProject({ title: 'x', tags: ['casual', 'bogus', 'waiting', 'casual', 3] })
  assert.deepEqual(p.tags, ['waiting', 'casual'])
  assert.equal('tags' in normalizeProject({ title: 'y', tags: ['bogus'] }), false)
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
