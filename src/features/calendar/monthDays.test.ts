import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { PlacedTodo } from '@/data/selectors'
import { monthDays, overdue, shiftMonth } from './monthDays'

test('月历：周日开始，补齐首尾两周；跨年翻月', () => {
  const days = monthDays('2026-12')
  assert.equal(days.length, 35)
  assert.equal(days[0], '2026-11-29')
  assert.equal(days.at(-1), '2027-01-02')
  assert.equal(monthDays('2026-02').length, 28)
  assert.equal(monthDays('2026-08').length, 42)
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2026-01', -1), '2025-12')
})

test('逾期：只算今天以前未完成的，给出最早的一天', () => {
  const item = (done: boolean) => ({ project: null, todo: { done } }) as unknown as PlacedTodo
  const days = new Map([
    ['2026-12-20', [item(false), item(true)]],
    ['2026-12-10', [item(true)]],
    ['2026-12-15', [item(false)]],
    ['2026-12-31', [item(false)]],
  ])
  assert.deepEqual(overdue(days, '2026-12-31'), { count: 2, first: '2026-12-15' })
  assert.deepEqual(overdue(new Map(), '2026-12-31'), { count: 0, first: null })
})
