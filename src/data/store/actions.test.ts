import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { defaultStages } from '@/data/types'
import { createDebouncedLocalStorage, setPersistBackend, unlockPersistWrites } from '@/data/persist'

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

unlockPersistWrites()
mem.clear()

// store 跳过加载时的水合，测试里像网页版启动流程一样设置后端，导入后 rehydrate。
setPersistBackend(createDebouncedLocalStorage())

const { useStore } = (await import(`./index.ts?actions=${Date.now()}`)) as typeof import('./index')

await useStore.persist.rehydrate()

function add(title: string) {
  return useStore.getState().addProject({
    title,
    description: '',
    color: 'oklch(0.72 0.15 264)',
    stage: 'literature',
    stages: defaultStages(),
    startDate: '2026-09-05',
    collaborators: [],
    todos: [],
    notes: '',
  })
}

beforeEach(() => {
  useStore.setState({ projects: [], inbox: [], sessions: [], activeTimer: null, undoStack: [] })
})

test('addProject prepends and removeProject undo restores the same index', () => {
  const a = add('A')
  const b = add('B')
  assert.equal(useStore.getState().projects[0].id, b)
  const token = useStore.getState().removeProject(a)
  assert.ok(token)
  useStore.getState().undo(token)
  assert.deepEqual(
    useStore.getState().projects.map((p) => p.id),
    [b, a],
  )
})

test("undo('') does not revert the newest entry", () => {
  const id = add('keep')
  useStore.getState().removeProject(id)
  const before = useStore.getState().projects.map((p) => p.id)
  const entry = useStore.getState().undo('')
  assert.equal(entry, null)
  assert.deepEqual(
    useStore.getState().projects.map((p) => p.id),
    before,
  )
})

test('clearAll nulls the timer and is undoable', () => {
  add('x')
  useStore.setState({
    sessions: [
      {
        id: 's1',
        plannedMin: 30,
        startedAt: 1_000,
        endedAt: 1_000 + 30 * 60_000,
        completed: true,
      },
    ],
  })
  useStore.getState().startTimer({ plannedMin: 30 })
  assert.ok(useStore.getState().activeTimer)
  const startedAt = useStore.getState().activeTimer?.startedAt
  const token = useStore.getState().clearAll()
  assert.equal(useStore.getState().projects.length, 0)
  assert.equal(useStore.getState().sessions.length, 0)
  assert.equal(useStore.getState().activeTimer, null)
  useStore.getState().undo(token)
  assert.ok(useStore.getState().projects.length > 0)
  assert.equal(useStore.getState().sessions.length, 1)
  assert.equal(useStore.getState().activeTimer?.startedAt, startedAt)
})

test('completeTimer returns null when a session with the same startedAt already exists', () => {
  const orig = Date.now
  const now = 4_000_000
  Date.now = () => now
  try {
    useStore.getState().startTimer({ plannedMin: 30 })
    const startedAt = useStore.getState().activeTimer?.startedAt
    assert.ok(startedAt)
    useStore.setState({
      sessions: [
        {
          id: 'dup',
          plannedMin: 30,
          startedAt,
          endedAt: startedAt + 30 * 60_000,
          completed: true,
        },
      ],
    })
    const before = useStore.getState().sessions.length
    assert.equal(useStore.getState().completeTimer(), null)
    assert.equal(useStore.getState().sessions.length, before)
    assert.equal(useStore.getState().activeTimer, null)
  } finally {
    Date.now = orig
  }
})

test('replaceState keeps a running timer', () => {
  useStore.getState().startTimer({ plannedMin: 25 })
  useStore.getState().replaceState({
    projects: [],
    sessions: [],
    notes: [],
    reviews: [],
    inbox: [],
    version: useStore.getState().version,
  })
  assert.ok(useStore.getState().activeTimer)
  useStore.getState().cancelTimer()
})

test('undo of replaceState does not restore a previous timer', () => {
  const token = useStore.getState().replaceState({
    projects: [],
    sessions: [],
    notes: [],
    reviews: [],
    inbox: [],
    version: useStore.getState().version,
  })
  useStore.getState().startTimer({ plannedMin: 20 })
  const startedAt = useStore.getState().activeTimer?.startedAt
  useStore.getState().undo(token)
  assert.equal(useStore.getState().activeTimer?.startedAt, startedAt)
})

test('completeTimer discards spans under 60s and records a 5 minute early stop', () => {
  const orig = Date.now
  let now = 2_000_000
  Date.now = () => now
  try {
    useStore.setState({ sessions: [], activeTimer: null })
    useStore.getState().startTimer({ plannedMin: 30 })
    now += 30_000
    assert.equal(useStore.getState().completeTimer({ early: true }), null)

    useStore.getState().startTimer({ plannedMin: 30 })
    now += 5 * 60_000
    const s = useStore.getState().completeTimer({ early: true })
    assert.ok(s)
    assert.equal(s.completed, false)
    assert.equal(s.plannedMin, 30)
    assert.equal(s.endedAt - s.startedAt, 5 * 60_000)
    assert.equal(useStore.getState().sessions[0].id, s.id)
  } finally {
    Date.now = orig
  }
})

test('addTodo without a priority lands in 待分配; setting a priority clears it', () => {
  const pid = add('P')
  const s = useStore.getState()
  const pooled = s.addTodo(pid, { title: 'new' })
  const ranked = s.addTodo(pid, { title: 'ranked', priority: 'high' })
  const todos = () => useStore.getState().projects[0].todos
  assert.equal(todos().find((t) => t.id === pooled)?.pending, true)
  assert.equal(todos().find((t) => t.id === ranked)?.pending, undefined)

  useStore.getState().updateTodo(pooled, { title: 'renamed' })
  assert.equal(todos().find((t) => t.id === pooled)?.pending, true)
  useStore.getState().updateTodo(pooled, { priority: 'low' })
  const after = todos().find((t) => t.id === pooled)
  assert.equal(after?.pending, undefined)
  assert.equal(after?.priority, 'low')
})

test('reorderProjects moves only the listed projects and keeps archived ones in place', () => {
  const a = add('A')
  const b = add('B')
  const c = add('C')
  // 顺序 [c, b, a]，归档 b 后首页只有 c、a。
  useStore.getState().archiveProject(b, true)
  useStore.getState().reorderProjects([a, c])
  assert.deepEqual(
    useStore.getState().projects.map((p) => p.id),
    [a, b, c],
  )
})

test('toggleProjectTag adds in canonical order and removes the field when empty', () => {
  const a = add('A')
  useStore.getState().toggleProjectTag(a, 'urgent')
  useStore.getState().toggleProjectTag(a, 'waiting')
  assert.deepEqual(useStore.getState().projects[0].tags, ['waiting', 'urgent'])
  useStore.getState().toggleProjectTag(a, 'waiting')
  useStore.getState().toggleProjectTag(a, 'urgent')
  assert.equal('tags' in useStore.getState().projects[0], false)
})

test('addTodo leaves the due date empty unless one is given', () => {
  const a = add('A')
  const t = useStore.getState().addTodo(a, { title: 'x' })
  assert.equal(useStore.getState().projects[0].todos.find((x) => x.id === t)?.endDate, '')
})

test('moveTodo moves a todo to the end of another project and remaps an unknown stage', () => {
  const a = add('A')
  const b = add('B')
  const t = useStore.getState().addTodo(a, { title: 'x', stage: 'custom' })
  useStore.getState().addTodo(b, { title: 'y' })
  useStore.getState().moveTodo(t, b)
  const projects = useStore.getState().projects
  const pa = projects.find((p) => p.id === a)!
  const pb = projects.find((p) => p.id === b)!
  assert.equal(pa.todos.length, 0)
  assert.deepEqual(
    pb.todos.map((x) => x.title),
    ['y', 'x'],
  )
  assert.equal(pb.todos[1].stage, pb.stage)
})

test('addManualSession snapshots the todo, marks manual, and keeps newest-first order', () => {
  const M = 60_000
  const pid = add('补记项目')
  const tid = useStore.getState().addTodo(pid, { title: '写方法节' })
  useStore.setState({
    sessions: [
      { id: 'new', plannedMin: 30, startedAt: 500 * M, endedAt: 530 * M, completed: true },
      { id: 'old', plannedMin: 30, startedAt: 100 * M, endedAt: 130 * M, completed: true },
    ],
  })
  const s = useStore.getState().addManualSession({
    startedAt: 300 * M,
    endedAt: 345 * M,
    projectId: pid,
    todoId: tid,
  })
  assert.equal(s.manual, true)
  assert.equal(s.completed, true)
  assert.equal(s.plannedMin, 45)
  assert.equal(s.projectTitle, '补记项目')
  assert.equal(s.todoTitle, '写方法节')
  assert.deepEqual(
    useStore.getState().sessions.map((x: { id: string }) => x.id),
    ['new', s.id, 'old'],
  )
  assert.throws(() => useStore.getState().addManualSession({ startedAt: 10 * M, endedAt: 10 * M }))

  const free = useStore.getState().addManualSession({
    startedAt: 600 * M,
    endedAt: 630 * M,
    label: ' 英语 ',
    note: ' 背单词 ',
  })
  assert.equal(free.label, '英语')
  assert.equal(free.note, '背单词')
  assert.equal(free.projectId, undefined)
  // 绑定项目时不保存自定义事项名。
  const bound = useStore.getState().addManualSession({
    startedAt: 700 * M,
    endedAt: 730 * M,
    projectId: pid,
    label: '英语',
  })
  assert.equal('label' in bound, false)
})

test('未加入项目的任务：新建、修改、移入项目、移出项目、删除与撤销', () => {
  const st = () => useStore.getState()
  const p = add('P')
  const id = st().addTodo(null, { title: '买牛奶' })
  assert.deepEqual(
    st().inbox.map((t) => [t.id, t.stage, t.pending]),
    [[id, '', true]],
  )
  st().updateTodo(id, { priority: 'high' })
  assert.equal(st().inbox[0].pending, undefined)

  st().startTimer({ plannedMin: 30, todoId: id })
  assert.equal(st().activeTimer?.todoTitle, '买牛奶')

  st().moveTodo(id, p)
  assert.equal(st().inbox.length, 0)
  assert.deepEqual(
    st().projects[0].todos.map((t) => [t.id, t.stage]),
    [[id, 'literature']],
  )
  st().moveTodo(id, null)
  assert.equal(st().projects[0].todos.length, 0)
  assert.equal(st().inbox[0].stage, '')

  const token = st().removeTodo(id)
  assert.equal(st().inbox.length, 0)
  st().undo(token)
  assert.equal(st().inbox[0].title, '买牛奶')

  st().updateTodo(id, { done: true })
  assert.ok(st().inbox[0].doneAt)
})

test('没有实际变化的修改不产生新状态', () => {
  const st = () => useStore.getState()
  const projectId = st().addProject({
    title: '不变',
    description: '',
    color: '#3e63dd',
    stage: 'literature',
    stages: defaultStages(),
    startDate: '2026-09-05',
    collaborators: [],
    todos: [],
    notes: '',
  })
  const id = st().addTodo(projectId, { title: '任务', priority: 'high' })
  const before = st().projects
  st().updateTodo(id, { title: '任务', priority: 'high' })
  st().updateProject(projectId, { title: '不变' })
  st().moveTodo(id, projectId)
  assert.equal(st().projects, before)
})
