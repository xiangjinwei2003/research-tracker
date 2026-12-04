import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isSessionId, parseTranscriptLines, userInput } from './codeTranscriptParse'

const line = (o: Record<string, unknown>) => JSON.stringify(o)
const user = (content: unknown, extra: Record<string, unknown> = {}) => ({
  type: 'user',
  isSidechain: false,
  timestamp: '2026-12-01T03:00:00.000Z',
  cwd: '/w/示例项目',
  origin: { kind: 'human' },
  message: { role: 'user', content },
  ...extra,
})

test('用户输入：字符串内容与文字数组；工具结果、子代理、isMeta、非本人输入不算', () => {
  assert.deepEqual(userInput(user('改一下引言')), {
    at: Date.parse('2026-12-01T03:00:00.000Z'),
    text: '改一下引言',
    cwd: '/w/示例项目',
  })
  assert.equal(
    userInput(
      user([
        { type: 'text', text: '<system-reminder>\n提醒</system-reminder>' },
        { type: 'text', text: '读一下这份稿件' },
      ]),
    )?.text,
    '读一下这份稿件',
  )
  assert.equal(userInput(user([{ type: 'tool_result', content: 'x' }])), null)
  assert.equal(userInput(user('x', { isSidechain: true })), null)
  assert.equal(userInput(user('x', { isMeta: true })), null)
  assert.equal(userInput(user('x', { origin: { kind: 'system' } })), null)
  // 旧记录没有 origin 字段，照常算
  const { origin: _o, ...old } = user('旧版本的输入')
  assert.equal(userInput(old)?.text, '旧版本的输入')
  assert.equal(userInput({ ...user('x'), type: 'api-request-blob' }), null)
  assert.equal(userInput(user('x', { timestamp: '坏的' })), null)
})

test('用户输入：斜杠命令、本地命令输出、提醒、中断提示开头的去掉', () => {
  for (const t of [
    '<command-name>/clear</command-name>',
    '<local-command-stdout></local-command-stdout>',
    '<system-reminder>x</system-reminder>',
    'Caveat: The messages below',
    '[Request interrupted by user]',
    '   ',
  ])
    assert.equal(userInput(user(t)), null, t)
})

test('parseTranscriptLines：标题取最后一个；不完整的行跳过；会话 id 是 UUID', () => {
  const out = [
    line({ type: 'custom-title', customTitle: '旧标题' }),
    line(user('第一条')),
    line(user([{ type: 'tool_result', content: '结果' }])),
    line({ type: 'custom-title', customTitle: '新标题' }),
    line(user('第二条', { timestamp: '2026-12-02T03:00:00.000Z' })),
    '{"type":"user","message":{"role":"user","content":"截断的',
  ].join('\n')
  const t = parseTranscriptLines(out)
  assert.equal(t.title, '新标题')
  assert.deepEqual(
    t.inputs.map((i) => i.text),
    ['第一条', '第二条'],
  )
  assert.equal(parseTranscriptLines('').title, null)
  assert.equal(isSessionId('6c177705-99fa-4189-b2ff-1790aa261a58'), true)
  assert.equal(isSessionId('../x'), false)
  assert.equal(isSessionId('local_abc'), false)
})
