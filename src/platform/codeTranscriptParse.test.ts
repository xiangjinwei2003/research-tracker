import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DATA_EMPTY,
  DATA_FIELD_RE,
  IMAGE_TEXT,
  TRANSCRIPT_LINE_RE,
  isSessionId,
  parseTranscriptLines,
  sessionRecord,
  userInput,
} from './codeTranscriptParse'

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
    sessionId: null,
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

const image = (data = 'iVBORw0KGgo=') => ({
  type: 'image',
  source: { type: 'base64', media_type: 'image/png', data },
})

test('用户输入：图片写成「[图片]」，与文字按原顺序拼接；只有图片的也算一次输入', () => {
  assert.equal(
    userInput(user([image(), { type: 'text', text: '这张图哪里不对' }, image()]))?.text,
    `${IMAGE_TEXT}\n这张图哪里不对\n${IMAGE_TEXT}`,
  )
  assert.equal(userInput(user([image()]))?.text, IMAGE_TEXT)
  assert.equal(userInput(user([image(), { type: 'tool_result', content: 'x' }])), null)
})

test('用户输入与标题带上行里的 sessionId，没有时为 null', () => {
  assert.equal(userInput(user('x', { sessionId: 'abc' }))?.sessionId, 'abc')
  const t = parseTranscriptLines(
    [
      line({ type: 'custom-title', customTitle: '标题', sessionId: 'abc' }),
      line({ type: 'custom-title', customTitle: '旧格式' }),
    ].join('\n'),
  )
  assert.deepEqual(t.titles, [
    { title: '标题', sessionId: 'abc' },
    { title: '旧格式', sessionId: null },
  ])
})

test('sessionRecord：只取 sessionId 等于会话 id 或为空的输入与标题，复制来的输入按原会话计数', () => {
  const ME = 'aaaaaaaa-0000-4000-8000-000000000000'
  const OLD = 'bbbbbbbb-0000-4000-8000-000000000000'
  const OLDER = 'cccccccc-0000-4000-8000-000000000000'
  const t = parseTranscriptLines(
    [
      line({ type: 'custom-title', customTitle: '原会话的标题', sessionId: OLD }),
      line(user('复制 1', { sessionId: OLD })),
      line(user('复制 2', { sessionId: OLDER })),
      line(user('复制 3', { sessionId: OLD })),
      line({ type: 'custom-title', customTitle: '自己的标题', sessionId: ME }),
      line(user('自己的输入', { sessionId: ME })),
      line(user('旧格式的输入')),
      line({ type: 'custom-title', customTitle: '原会话后来改的标题', sessionId: OLD }),
    ].join('\n'),
  )
  const r = sessionRecord(t, ME)
  assert.equal(r.title, '自己的标题')
  assert.deepEqual(
    r.inputs.map((i) => i.text),
    ['自己的输入', '旧格式的输入'],
  )
  assert.deepEqual(r.copied, [
    { sessionId: OLD, count: 2 },
    { sessionId: OLDER, count: 1 },
  ])
  assert.equal(sessionRecord(t, OLD).title, '原会话后来改的标题')
  assert.equal(sessionRecord({ titles: [], inputs: [] }, ME).title, null)
})

test('取行的正则：字符串内容、以文字或图片开头的数组、标题行；data 字段清空后仍是合法 JSON', () => {
  const pick = new RegExp(TRANSCRIPT_LINE_RE)
  const taken = [
    line(user('字符串')),
    line(user([{ type: 'text', text: '文字' }])),
    line(user([image(), { type: 'text', text: '截图' }])),
    line({ type: 'custom-title', customTitle: '标题' }),
  ]
  const skipped = [
    line(user([{ type: 'tool_result', content: '结果' }])),
    line({ type: 'assistant', message: { role: 'assistant', content: '回答' } }),
    line({ type: 'summary', summary: '"role":"user"' }),
  ]
  for (const l of taken) assert.ok(pick.test(l), l)
  for (const l of skipped) assert.ok(!pick.test(l), l)

  const clear = (l: string) => l.replace(new RegExp(DATA_FIELD_RE, 'g'), DATA_EMPTY)
  const big = line(user([image('A'.repeat(200_000)), { type: 'text', text: '截图' }]))
  const cleared = clear(big)
  assert.ok(cleared.length < 400)
  assert.equal(JSON.parse(cleared).message.content[0].source.data, '')
  assert.equal(userInput(JSON.parse(cleared))?.text, `${IMAGE_TEXT}\n截图`)
  // 字符串里的转义引号不会让替换提前结束
  const escaped = line({ data: 'a"b\\', keep: 1 })
  assert.deepEqual(JSON.parse(clear(escaped)), { data: '', keep: 1 })
})

test('parseTranscriptLines：标题按顺序保留；不完整的行跳过；会话 id 是 UUID', () => {
  const out = [
    line({ type: 'custom-title', customTitle: '旧标题' }),
    line(user('第一条')),
    line(user([{ type: 'tool_result', content: '结果' }])),
    line({ type: 'custom-title', customTitle: '新标题' }),
    line(user('第二条', { timestamp: '2026-12-02T03:00:00.000Z' })),
    '{"type":"user","message":{"role":"user","content":"截断的',
  ].join('\n')
  const t = parseTranscriptLines(out)
  assert.deepEqual(
    t.titles.map((x) => x.title),
    ['旧标题', '新标题'],
  )
  assert.deepEqual(
    t.inputs.map((i) => i.text),
    ['第一条', '第二条'],
  )
  assert.deepEqual(parseTranscriptLines('').titles, [])
  assert.equal(isSessionId('6c177705-99fa-4189-b2ff-1790aa261a58'), true)
  assert.equal(isSessionId('../x'), false)
  assert.equal(isSessionId('local_abc'), false)
})
