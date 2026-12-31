import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFlag, createPreference } from './preference'

const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: Pick<Storage, 'getItem' | 'setItem'> }).localStorage = {
  getItem: (k) => mem.get(k) ?? null,
  setItem: (k, v) => void mem.set(k, v),
}

test('没有存过时用初始值，设置后写入并通知一次', () => {
  const flag = createFlag('a', true)
  let calls = 0
  flag.subscribe(() => calls++)
  assert.equal(flag.get(), true)
  flag.set(true)
  assert.equal(calls, 0)
  flag.set(false)
  assert.equal(calls, 1)
  assert.equal(mem.get('a'), '0')
  assert.equal(createFlag('a', true).get(), false)
})

test('localStorage 抛错时这次打开期间仍按设置的值', () => {
  const pref = createPreference<string>('b', { parse: (raw) => raw ?? 'x', format: (v) => v })
  const original = localStorage.setItem
  localStorage.setItem = () => {
    throw new Error('quota')
  }
  pref.set('y')
  localStorage.setItem = original
  assert.equal(pref.get(), 'y')
  assert.equal(mem.has('b'), false)
})
