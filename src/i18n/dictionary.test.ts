import { test } from 'node:test'
import assert from 'node:assert/strict'
import en from './en.json' with { type: 'json' }
import zh from './zh.json' with { type: 'json' }

type Tree = { [key: string]: string | Tree }

/** 展开成「键 → 文字」。 */
function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') out.set(path, value)
    else for (const [k, v] of flatten(value, path)) out.set(k, v)
  }
  return out
}

const zhText = flatten(zh)
const enText = flatten(en)
const variables = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()

test('两份字典的键一致；英文多出的只有单数形式', () => {
  assert.deepEqual(
    [...zhText.keys()].filter((k) => !enText.has(k)),
    [],
  )
  assert.deepEqual(
    [...enText.keys()].filter((k) => !zhText.has(k) && !zhText.has(k.replace(/_one$/, '_other'))),
    [],
  )
})

test('同一个键的变量一致', () => {
  for (const [key, text] of zhText) {
    assert.deepEqual(variables(enText.get(key) ?? ''), variables(text), key)
  }
})

test('没有空文字、中点分隔与中文半角标点', () => {
  for (const [key, text] of [...zhText, ...enText]) {
    assert.ok(text.trim(), key)
    assert.doesNotMatch(text, /·/, key)
  }
  for (const [key, text] of zhText) assert.doesNotMatch(text, /[一-鿿][,:;?!]/, key)
})
