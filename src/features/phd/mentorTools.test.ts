import { test } from 'node:test'
import assert from 'node:assert/strict'
import { READ_LIMIT_REACHED, buildMentorTools, readBudget } from './mentorTools'

test('readBudget：累计不超过上限时原样返回', () => {
  const b = readBudget(10)
  assert.equal(b.take('abcd'), 'abcd')
  assert.equal(b.take('efghij'), 'efghij')
  assert.equal(b.spent, false)
})

test('readBudget：超过上限的那一次和之后都返回上限说明', () => {
  const b = readBudget(10)
  assert.equal(b.take('abcdefgh'), 'abcdefgh')
  assert.equal(b.take('ijk'), READ_LIMIT_REACHED)
  assert.equal(b.spent, true)
  assert.equal(b.take('x'), READ_LIMIT_REACHED)
})

test('readBudget：按 UTF-8 字节计', () => {
  const b = readBudget(6)
  assert.equal(b.take('稿件'), '稿件')
  assert.equal(b.take('一'), READ_LIMIT_REACHED)
})

test('buildMentorTools：名称、说明与参数符合 sample 的要求', () => {
  const tools = buildMentorTools({ fromMs: 0, toMs: 1, onActivity: () => undefined })
  const names = tools.map((t) => t.name)
  assert.equal(new Set(names).size, names.length)
  const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length
  for (const t of tools) {
    assert.match(t.name, /^[A-Za-z0-9_-]{1,128}$/)
    assert.ok(new TextEncoder().encode(t.description).length <= 1024, t.name)
    assert.ok(bytes(t.inputSchema) <= 4096, t.name)
  }
})
