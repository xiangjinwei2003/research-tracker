import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOARD_GROUPS, buildBoard, groupPatch, NO_PROJECT, type BoardFilters } from './taskBoard'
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
  status: 'active',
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

const TODAY = '2026-09-16'
const inbox = [todo('milk', '买牛奶', TODAY), todo('old', '已完成', '', { done: true })]

function board(filters: Partial<BoardFilters> = {}, state = { projects, inbox: [] as Todo[] }) {
  return buildBoard(state, { query: '', projectId: 'all', due: 'any', ...filters }, TODAY)
}

/** 按分组先后排成一列的任务 id。 */
const ids = (...args: Parameters<typeof board>) => {
  const { groups } = board(...args)
  return BOARD_GROUPS.flatMap((g) => groups[g].map((x) => x.todo.id))
}

test('首页列出进行中项目的全部未完成任务，按优先级分组，组内按日期排列，没有日期的在最后', () => {
  const result = board()
  assert.deepEqual(ids(), ['late', 'today', 'beta', 'future', 'undated', 'edge'])
  assert.deepEqual([result.shown, result.overdue, result.dueToday], [6, 1, 1])
})

test('搜索、项目与日期筛选取交集；逾期与今天到期的数量不受筛选影响', () => {
  assert.deepEqual(ids({ query: 'alpha', projectId: 'p1', due: 'overdue' }), ['late'])
  assert.deepEqual(ids({ query: 'PAPER' }), ['beta'])
  assert.deepEqual(ids({ due: 'today' }), ['today'])
  assert.deepEqual(ids({ due: 'undated' }), ['undated'])
  const { shown, overdue, dueToday } = board({ projectId: 'p2' })
  assert.deepEqual([shown, overdue, dueToday], [1, 1, 1])
})

test('待分配的任务不论优先级都在最后一组；放进某组时写回对应的字段', () => {
  const pending = todo('wait', '待分配', '', { pending: true, priority: 'high' })
  const { groups } = board({}, { projects: [project('p', 'P', [pending])], inbox: [] })
  assert.deepEqual(
    groups.pending.map((x) => x.todo.id),
    ['wait'],
  )
  assert.deepEqual(groupPatch('pending'), { pending: true })
  assert.deepEqual(groupPatch('low'), { priority: 'low' })
})

test('未加入项目的任务可以单独筛选，按项目筛选时不出现', () => {
  const state = { projects, inbox }
  assert.ok(ids({}, state).includes('milk'))
  assert.deepEqual(ids({ projectId: NO_PROJECT }, state), ['milk'])
  assert.deepEqual(ids({ projectId: 'p2' }, state), ['beta'])
  assert.deepEqual(ids({ query: '牛奶' }, state), ['milk'])
})
