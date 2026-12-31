import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOARD_GROUPS, NO_PROJECT, boardGroup, buildBoard, parseTodoDragPayload } from './taskBoard'
import { defaultStages, type Project, type Todo } from '@/data/types'

const todo = (id: string, title: string, endDate: string, extra: Partial<Todo> = {}): Todo => ({
  id,
  title,
  endDate,
  done: false,
  stage: 'literature',
  ...extra,
})

const project = (id: string, title: string, todos: Todo[], archived = false): Project => ({
  id,
  title,
  description: '',
  color: '#28634b',
  stage: 'literature',
  stages: defaultStages(),
  startDate: '2026-09-01',
  collaborators: [],
  todos,
  notes: '',
  archived,
  createdAt: '',
  updatedAt: '',
})

const projects = [
  project('p1', 'Alpha Study', [
    todo('late', 'Late synthesis', '2026-09-15', { priority: 'high' }),
    todo('today', 'Interview today', '2026-09-16'),
    todo('edge', 'Window edge', '2026-09-23', { priority: 'low' }),
    todo('future', 'Far future', '2026-10-01'),
    todo('undated', 'Undated', ''),
    todo('done', 'Done task', '2026-09-16', { done: true }),
  ]),
  project('p2', 'Beta Lab', [todo('beta', 'Paper draft', '2026-09-17')]),
  project('arch', 'Archived', [todo('hidden', 'Hidden', '2026-09-16')], true),
]

test('the board lists every unfinished task of active projects, whatever its due date', () => {
  const result = buildBoard(
    { projects, inbox: [] },
    {
      today: '2026-09-16',
      query: '',
      projectId: 'all',
      due: 'any',
    },
  )
  assert.deepEqual(
    result.items.map((x) => x.todo.id),
    ['late', 'today', 'beta', 'future', 'undated', 'edge'],
  )
  assert.deepEqual(result.stats, { total: 6, overdue: 1, dueToday: 1 })
})

test('search, project and overdue filters form an intersection', () => {
  const all = buildBoard(
    { projects, inbox: [] },
    {
      today: '2026-09-16',
      query: 'alpha',
      projectId: 'p1',
      due: 'overdue',
    },
  )
  assert.deepEqual(
    all.items.map((x) => x.todo.id),
    ['late'],
  )
  const taskSearch = buildBoard(
    { projects, inbox: [] },
    {
      today: '2026-09-16',
      query: 'PAPER',
      projectId: 'all',
      due: 'any',
    },
  )
  assert.deepEqual(
    taskSearch.items.map((x) => x.todo.id),
    ['beta'],
  )
})

test('exact due-date and undated filters only return their matching tasks', () => {
  const base = {
    today: '2026-09-16',
    query: '',
    projectId: 'all',
  }
  assert.deepEqual(
    buildBoard(
      { projects, inbox: [] },
      {
        ...base,
        due: '2026-09-17',
      },
    ).items.map((x) => x.todo.id),
    ['beta'],
  )
  assert.deepEqual(
    buildBoard(
      { projects, inbox: [] },
      {
        ...base,
        due: 'undated',
      },
    ).items.map((x) => x.todo.id),
    ['undated'],
  )
})

test('drag payload accepts both supported payload shapes and rejects malformed data', () => {
  assert.deepEqual(parseTodoDragPayload('{"projectId":"p","todoId":"t"}'), {
    projectId: 'p',
    todoId: 't',
  })
  assert.equal(parseTodoDragPayload('t'), null)
  assert.equal(parseTodoDragPayload('{"projectId":"","todoId":"t"}'), null)
  assert.equal(parseTodoDragPayload('not-json'), null)
})

test("home groups run high, normal, low, then pending, whatever the pending task's priority", () => {
  const items = buildBoard(
    {
      inbox: [],
      projects: [
        project('p', 'P', [
          todo('a', 'pending overdue', '2026-10-01', { pending: true, priority: 'high' }),
          todo('b', 'low later', '2026-12-01', { priority: 'low' }),
          todo('c', 'normal soon', '2026-11-03', { priority: 'normal' }),
        ]),
      ],
    },
    {
      today: '2026-11-01',
      query: '',
      projectId: 'all',
      due: 'any',
    },
  ).items
  assert.deepEqual(
    BOARD_GROUPS.flatMap((group) =>
      items.filter((x) => boardGroup(x.todo) === group).map((x) => x.todo.id),
    ),
    ['c', 'b', 'a'],
  )
})

test('未加入项目的任务出现在首页，可以单独筛选，按项目筛选时不出现', () => {
  const inbox = [todo('milk', '买牛奶', '2026-09-16'), todo('old', '已完成', '', { done: true })]
  const ids = (projectId: string, query = '') =>
    buildBoard(
      { projects, inbox },
      { today: '2026-09-16', query, projectId, due: 'any' },
    ).items.map((x) => x.todo.id)
  assert.ok(ids('all').includes('milk'))
  assert.deepEqual(ids(NO_PROJECT), ['milk'])
  assert.deepEqual(ids('p2'), ['beta'])
  assert.deepEqual(ids('all', '牛奶'), ['milk'])
})
