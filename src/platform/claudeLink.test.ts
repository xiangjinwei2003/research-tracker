import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CLAUDE_PROMPT_MAX, claudeCodeNewUrl, folderName, isAbsoluteFolder } from './claudeLink'

test('深链接：桌面应用按 URL 解析后得到原样的提示词和目录', () => {
  const prompt = '整理 proj-a 的实验记录 & 写 Method #1\n第二行：a+b=c，100% 完成'
  const folder = '/Users/me/Documents/Projects/todo web'
  const url = claudeCodeNewUrl({ prompt, folder })
  const parsed = new URL(url)
  assert.equal(parsed.protocol, 'claude:')
  assert.equal(parsed.host, 'code')
  assert.equal(parsed.pathname, '/new')
  assert.equal(parsed.searchParams.get('q'), prompt)
  assert.deepEqual(parsed.searchParams.getAll('folder'), [folder])
  assert.equal(new URL(claudeCodeNewUrl({ prompt: 'x' })).searchParams.has('folder'), false)
})

test('深链接：超过 14336 个字符或目录不是绝对路径时报错', () => {
  assert.equal(CLAUDE_PROMPT_MAX, 14336)
  assert.doesNotThrow(() => claudeCodeNewUrl({ prompt: '字'.repeat(CLAUDE_PROMPT_MAX) }))
  assert.throws(
    () => claudeCodeNewUrl({ prompt: '字'.repeat(CLAUDE_PROMPT_MAX + 1) }),
    /超过 14336/,
  )
  assert.throws(() => claudeCodeNewUrl({ prompt: 'x', folder: '~/Documents' }), /绝对路径/)
  assert.throws(() => claudeCodeNewUrl({ prompt: 'x', folder: 'Projects/proj-a' }), /绝对路径/)
})

test('绝对路径判断与目录名', () => {
  assert.equal(isAbsoluteFolder('/Users/me'), true)
  assert.equal(isAbsoluteFolder('C:\\Users\\me'), true)
  assert.equal(isAbsoluteFolder('~/Documents'), false)
  assert.equal(isAbsoluteFolder('proj-a'), false)
  assert.equal(folderName('/Users/me/Documents/Projects/todo web/'), 'todo web')
  assert.equal(folderName('C:\\work\\proj-a'), 'proj-a')
})
