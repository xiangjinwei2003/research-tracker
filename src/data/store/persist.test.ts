/** 通过全新的 store 模块测试持久化恢复：模拟 localStorage，导入 store，再执行恢复（store 在模块加载时跳过恢复）。 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  defaultStages,
  PROJECT_COLOR_PRESETS,
  LEGACY_PROJECT_COLOR_PRESETS,
  OKLCH_PROJECT_COLOR_PRESETS,
} from '@/data/types'
import {
  createDebouncedLocalStorage,
  PERSIST_NAME,
  setPersistBackend,
  unlockPersistWrites,
} from '@/data/persist'

const mem = new Map<string, string>()
const localStorageMock = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => {
    mem.set(k, v)
  },
  removeItem: (k: string) => {
    mem.delete(k)
  },
  clear: () => mem.clear(),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() {
    return mem.size
  },
}
;(globalThis as unknown as { localStorage: typeof localStorageMock }).localStorage =
  localStorageMock
;(globalThis as unknown as { window: { addEventListener: () => void } }).window = {
  addEventListener: () => {},
}
;(globalThis as unknown as { document: { addEventListener: () => void } }).document = {
  addEventListener: () => {},
}

const here = dirname(fileURLToPath(import.meta.url))
const readme = readFileSync(join(here, '..', '..', '..', 'README.md'), 'utf8')

// store 跳过加载时的水合，测试里像网页版启动流程一样设置后端，导入后 rehydrate。
setPersistBackend(createDebouncedLocalStorage())

test('README 数据与隐私 names the persist key', () => {
  assert.match(readme, /所有数据存在浏览器的 \*\*localStorage\*\*，键名 `research-tracker-v2`/)
  assert.equal(PERSIST_NAME, 'research-tracker-v2')
})

test('hydrate reads a seeded persist envelope', async () => {
  unlockPersistWrites()
  mem.clear()
  mem.set(
    PERSIST_NAME,
    JSON.stringify({
      state: {
        projects: [
          {
            id: 'p1',
            title: 'seeded',
            description: '',
            status: 'active',
            color: 'oklch(0.72 0.15 264)',
            stage: 'literature',
            stages: defaultStages(),
            startDate: '2026-09-05',
            collaborators: [],
            todos: [],
            notes: '',
            archived: false,
            createdAt: '2026-09-05T00:00:00.000Z',
            updatedAt: '2026-09-05T00:00:00.000Z',
          },
        ],
        sessions: [],
        activeTimer: null,
        version: 7,
      },
      version: 7,
    }),
  )
  const { useStore } = (await import(
    `./index.ts?hydrate=${Date.now()}`
  )) as typeof import('./index')
  await useStore.persist.rehydrate()
  const hit = useStore.getState().projects.find((p) => p.id === 'p1')
  assert.equal(hit?.title, 'seeded')
})

test('addProject writes PERSIST_NAME without undoStack', async () => {
  unlockPersistWrites()
  mem.clear()
  const name = PERSIST_NAME
  const { useStore } = (await import(`./index.ts?write=${Date.now()}`)) as typeof import('./index')
  await useStore.persist.rehydrate()
  const id = useStore.getState().addProject({
    title: 'persist-write',
    description: '',
    status: 'active',
    color: 'oklch(0.78 0.10 250)',
    stage: 'literature',
    stages: defaultStages(),
    startDate: '2026-09-05',
    collaborators: [],
    todos: [],
    notes: '',
  })
  await new Promise((r) => setTimeout(r, 20))
  const raw = localStorage.getItem(name)
  assert.ok(raw)
  const parsed = JSON.parse(raw) as {
    version: number
    state: { projects: { id: string; title: string }[]; undoStack?: unknown }
  }
  assert.equal(typeof parsed.version, 'number')
  assert.ok(Array.isArray(parsed.state.projects))
  const saved = parsed.state.projects.find((p) => p.id === id)
  assert.deepEqual({ id: saved?.id, title: saved?.title }, { id, title: 'persist-write' })
  assert.equal('undoStack' in parsed.state, false)
})

test('hydrate of envelope version 5 respreads the old auto slot', async () => {
  unlockPersistWrites()
  mem.clear()
  const stages = defaultStages()
  const base = {
    description: '',
    stage: 'literature',
    stages,
    startDate: '2026-09-05',
    collaborators: [] as [],
    todos: [] as [],
    notes: '',
    archived: false,
    createdAt: '2026-09-05T00:00:00.000Z',
    updatedAt: '2026-09-05T00:00:00.000Z',
  }
  mem.set(
    PERSIST_NAME,
    JSON.stringify({
      state: {
        projects: [
          { ...base, id: 'p0', title: 'a', color: PROJECT_COLOR_PRESETS[3] },
          { ...base, id: 'p1', title: 'b', color: LEGACY_PROJECT_COLOR_PRESETS[1] },
        ],
        sessions: [],
        activeTimer: null,
        version: 5,
      },
      version: 5,
    }),
  )
  const { useStore } = (await import(`./index.ts?v5=${Date.now()}`)) as typeof import('./index')
  await useStore.persist.rehydrate()
  const b = useStore.getState().projects.find((p) => p.id === 'p1')
  assert.equal(b?.color, PROJECT_COLOR_PRESETS[1])
})

test('版本 10 的数据读入时，oklch 预设色换成 Radix 第 9 阶', async () => {
  unlockPersistWrites()
  mem.clear()
  const base = {
    description: '',
    stage: 'literature',
    stages: defaultStages(),
    startDate: '2026-09-05',
    collaborators: [] as [],
    todos: [] as [],
    notes: '',
    archived: false,
    createdAt: '2026-09-05T00:00:00.000Z',
    updatedAt: '2026-09-05T00:00:00.000Z',
  }
  mem.set(
    PERSIST_NAME,
    JSON.stringify({
      state: {
        projects: [
          { ...base, id: 'p0', title: 'a', color: OKLCH_PROJECT_COLOR_PRESETS[7] },
          { ...base, id: 'p1', title: 'b', color: '#123456' },
        ],
        sessions: [],
        activeTimer: null,
        version: 10,
      },
      version: 10,
    }),
  )
  const { useStore } = (await import(`./index.ts?v10=${Date.now()}`)) as typeof import('./index')
  await useStore.persist.rehydrate()
  const [a, b] = useStore.getState().projects
  assert.equal(a.color, PROJECT_COLOR_PRESETS[7])
  assert.equal(b.color, '#123456')
})

test('Schema 13 迁移经过 store 恢复：从 0 点开始的旧补记标为 untimed', async () => {
  unlockPersistWrites()
  mem.clear()
  const midnight = new Date(2026, 10, 5).getTime()
  const evening = new Date(2026, 10, 5, 19, 0).getTime()
  const rec = (id: string, startedAt: number) => ({
    id,
    plannedMin: 60,
    startedAt,
    endedAt: startedAt + 60 * 60_000,
    completed: true,
    manual: true,
  })
  mem.set(
    PERSIST_NAME,
    JSON.stringify({
      state: {
        projects: [],
        sessions: [rec('timed', evening), rec('old', midnight)],
        activeTimer: null,
        version: 12,
      },
      version: 12,
    }),
  )
  const { useStore } = (await import(`./index.ts?v12=${Date.now()}`)) as typeof import('./index')
  await useStore.persist.rehydrate()
  const byId = new Map(useStore.getState().sessions.map((s) => [s.id, s]))
  assert.equal(byId.get('old')?.untimed, true)
  assert.equal('untimed' in byId.get('timed')!, false)
})

test('corrupt JSON does not overwrite the original blob', async () => {
  unlockPersistWrites()
  mem.clear()
  mem.set(PERSIST_NAME, '{truncated')
  const { useStore } = (await import(
    `./index.ts?corrupt=${Date.now()}`
  )) as typeof import('./index')
  await useStore.persist.rehydrate()
  useStore.getState().addProject({
    title: 'should-not-flush',
    description: '',
    status: 'active',
    color: 'oklch(0.78 0.10 250)',
    stage: 'literature',
    stages: defaultStages(),
    startDate: '2026-09-05',
    collaborators: [],
    todos: [],
    notes: '',
  })
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(mem.get(PERSIST_NAME), '{truncated')
})
