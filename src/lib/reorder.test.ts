import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moved } from './reorder'

test('拖动排序：占据目标的位置，没有变化或目标不在列表里时返回 null', () => {
  assert.deepEqual(moved(['a', 'b', 'c'], 'a', 'c'), ['b', 'c', 'a'])
  assert.deepEqual(moved(['a', 'b', 'c'], 'c', 'a'), ['c', 'a', 'b'])
  assert.equal(moved(['a', 'b'], 'a', 'a'), null)
  assert.equal(moved(['a', 'b'], 'a', null), null)
  assert.equal(moved(['a', 'b'], 'a', 'x'), null)
})
