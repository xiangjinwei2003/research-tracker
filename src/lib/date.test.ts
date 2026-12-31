import { test } from 'node:test'
import assert from 'node:assert/strict'
import { daysBetween, dueTone, parse, shiftDay, weeksAhead } from './date'

test('parse 按本地日历解析，不合法时为 null', () => {
  const d = parse('2026-03-10')
  assert.deepEqual(
    d && [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()],
    [2026, 2, 10, 0],
  )
  assert.equal(parse(''), null)
  assert.equal(parse('not-a-date'), null)
})

test('天数与周数', () => {
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01')
  assert.equal(daysBetween('2026-09-07', '2026-09-10'), 3)
  assert.equal(daysBetween('2026-09-07', 'nope'), 0)
  assert.equal(weeksAhead('2026-09-13', '2026-09-07'), 0)
  assert.equal(weeksAhead('2026-09-14', '2026-09-07'), 1)
  assert.equal(weeksAhead('2026-09-06', '2026-09-07'), -1)
})

test('截止日期的紧迫程度', () => {
  assert.equal(dueTone('2026-10-06', '2026-10-07'), 'overdue')
  assert.equal(dueTone('2026-10-07', '2026-10-07'), 'today')
  assert.equal(dueTone('2026-10-20', '2026-10-07'), 'soon')
  assert.equal(dueTone('2026-10-21', '2026-10-07'), 'later')
  assert.equal(dueTone('', '2026-10-07'), null)
})
