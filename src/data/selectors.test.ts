import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findTodo, upcomingTodos } from './selectors'
import { defaultStages, type Project, type Todo } from './types'
import { today } from '@/lib/date'
import { addDays, format } from 'date-fns'

const day = (offset: number) =>
  format(addDays(new Date(`${today()}T00:00:00`), offset), 'yyyy-MM-dd')

const todo = (id: string, endDate: string, done = false): Todo => ({
  id,
  title: id,
  endDate,
  done,
  stage: 'literature',
})

const project = (id: string, todos: Todo[]): Project => ({
  id,
  title: id,
  description: '',
  status: 'active',
  color: '#28634b',
  stage: 'literature',
  stages: defaultStages(),
  startDate: '2026-09-01',
  collaborators: [],
  todos,
  notes: '',
  archived: false,
  createdAt: '',
  updatedAt: '',
})

test('findTodo：按任务 id 找到任务和所在项目，找不到时为 null', () => {
  const projects = [project('a', [todo('t1', '')]), project('b', [todo('t2', '')])]
  const state = { projects, inbox: [todo('t3', '')] }
  const found = findTodo(state, 't2')
  assert.equal(found?.project?.id, 'b')
  assert.equal(found?.todo.id, 't2')
  assert.deepEqual(findTodo(state, 't3'), { project: null, todo: state.inbox[0] })
  assert.equal(findTodo(state, 'missing'), null)
  // 引用没有变化时返回同一个对象。
  assert.equal(findTodo({ ...state }, 't2'), found)
})

test('upcomingTodos：逾期的在前，其余按截止日期，没有日期的排最后，不含已完成，最多 n 项', () => {
  const p = project('a', [
    todo('later', day(5)),
    todo('undated', ''),
    todo('overdue', day(-2)),
    todo('soon', day(1)),
    todo('done', day(-1), true),
  ])
  assert.deepEqual(
    upcomingTodos(p, today(), 10).map((t) => t.id),
    ['overdue', 'soon', 'later', 'undated'],
  )
  assert.deepEqual(
    upcomingTodos(p, today(), 2).map((t) => t.id),
    ['overdue', 'soon'],
  )
  // 不改动项目里原有的顺序。
  assert.deepEqual(
    p.todos.map((t) => t.id),
    ['later', 'undated', 'overdue', 'soon', 'done'],
  )
})
