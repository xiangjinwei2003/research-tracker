import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moved, slotAt } from './drag'

const rows = [0, 40, 80, 160].map((top, i) => ({ top, height: i === 2 ? 80 : 40 }))

test('拖动排序：越过相邻一项的中线才换位', () => {
  assert.equal(slotAt(rows, 0, 0), 0)
  assert.equal(slotAt(rows, 0, 19), 0)
  assert.equal(slotAt(rows, 0, 21), 1)
  // 第三项更高，要越过它自己的中线。
  assert.equal(slotAt(rows, 0, 79), 1)
  assert.equal(slotAt(rows, 0, 81), 2)
  assert.equal(slotAt(rows, 3, 121), 3)
  assert.equal(slotAt(rows, 3, 119), 2)
  assert.equal(slotAt(rows, 3, -50), 0)
  assert.equal(slotAt(rows, 1, 900), 3)
})

test('移动一项到新的位置，原数组不变', () => {
  const list = ['a', 'b', 'c']
  assert.deepEqual(moved(list, 0, 2), ['b', 'c', 'a'])
  assert.deepEqual(moved(list, 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moved(list, 1, 1), ['a', 'b', 'c'])
  assert.deepEqual(list, ['a', 'b', 'c'])
})
