import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MemFs } from '@/data/memFs'
import { setDesktop } from './desktop'
import { SETTINGS_FILE, parseGoal, parseSettings, readSettings, updateSettings } from './settings'

const fs = new MemFs()
setDesktop({ fs, os: { homedir: async () => '/Users/me' } } as unknown as ClaudeDesktop)

test('本机设置：没有文件时为空；合并写回；内容不是 JSON 时报错', async () => {
  const dir = '/Users/me/Documents/Projects/plan'
  assert.deepEqual(await readSettings(), {})
  assert.deepEqual(await updateSettings({ planDir: dir }), { planDir: dir })
  assert.deepEqual(JSON.parse(fs.files.get(SETTINGS_FILE)!), { planDir: dir })
  const goal = { text: '申请到博士全额奖学金', deadline: '2027-09' }
  assert.deepEqual(await updateSettings({ goal }), { planDir: dir, goal })
  assert.deepEqual(await readSettings(), { planDir: dir, goal })
  fs.files.set(SETTINGS_FILE, '{坏的')
  await assert.rejects(() => readSettings(), /不是有效的 JSON/)
})

test('目标：只接受非空的原文与合法的年月，去掉首尾空白', () => {
  assert.deepEqual(parseGoal({ text: ' 读博 ', deadline: '2027-01' }), {
    text: '读博',
    deadline: '2027-01',
  })
  assert.equal(parseGoal({ text: '  ', deadline: '2027-01' }), null)
  assert.equal(parseGoal({ text: '读博', deadline: '2027-13' }), null)
  assert.equal(parseGoal({ text: '读博', deadline: '2027-1' }), null)
  assert.equal(parseGoal({ text: '读博' }), null)
  assert.equal(parseGoal('读博'), null)
  assert.equal('goal' in parseSettings({ goal: { text: '', deadline: '2027-01' } }), false)
})
