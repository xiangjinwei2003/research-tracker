import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRunner } from './run'

test('新的一次开始时，上一次中止且不再是当前', () => {
  const runner = createRunner()
  const a = runner.start()
  assert.equal(a.current(), true)
  const b = runner.start()
  assert.equal(a.signal.aborted, true)
  assert.equal(a.current(), false)
  assert.equal(b.current(), true)
})

test('停止后不再是当前，可以重新开始', () => {
  const runner = createRunner()
  const a = runner.start()
  runner.stop()
  assert.equal(a.signal.aborted, true)
  assert.equal(a.current(), false)
  runner.stop()
  assert.equal(runner.start().current(), true)
})
