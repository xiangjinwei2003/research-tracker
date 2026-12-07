import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setDesktop } from './desktop'
import { TestDesktop } from './testDesktop'
import { workspaceRoots } from './workspace'
import { TRANSCRIPT_SED_SCRIPT, sessionPrompts, weekSessions } from './codeTranscripts'

const ROOT = '/Users/me/Documents/Projects'
const TR = '/Users/me/.claude/projects'
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'
/** 分叉自 A 的会话：前面是复制来的 A 的记录。 */
const D = '44444444-4444-4444-8444-444444444444'

const t = new TestDesktop()
  .dir(`${ROOT}/示例项目`)
  .file(`${TR}/-w-示例项目/${A}.jsonl`, '')
  .file(`${TR}/-w-其他/${B}.jsonl`, '')
  .file(`${TR}/-w-示例项目/${D}.jsonl`, '')
setDesktop(t.desktop())

const input = (text: unknown, at: string, cwd: string, sessionId?: string) =>
  JSON.stringify({
    type: 'user',
    timestamp: at,
    cwd,
    ...(sessionId ? { sessionId } : {}),
    origin: { kind: 'human' },
    message: { role: 'user', content: text },
  })
const title = (customTitle: string, sessionId: string) =>
  JSON.stringify({ type: 'custom-title', customTitle, sessionId })

const transcripts: Record<string, string> = {
  [A]: [
    input('上周的输入', '2026-11-20T01:00:00.000Z', `${ROOT}/示例项目`),
    JSON.stringify({ type: 'custom-title', customTitle: '整理稿件' }),
    input('这周第一条\n第二行', '2026-12-01T01:00:00.000Z', `${ROOT}/示例项目`),
    input('x'.repeat(900), '2026-12-02T01:00:00.000Z', `${ROOT}/示例项目`),
  ].join('\n'),
  [B]: input('工作区外的会话', '2026-12-01T01:00:00.000Z', '/Users/me/Downloads'),
  [C]: input('只有旧输入', '2026-11-01T01:00:00.000Z', `${ROOT}/示例项目`),
  [D]: [
    title('整理稿件', A),
    input('这周第一条', '2026-12-01T01:00:00.000Z', `${ROOT}/示例项目`, A),
    input('复制来的第二条', '2026-12-01T02:00:00.000Z', `${ROOT}/示例项目`, A),
    title('分叉出来的会话', D),
    input(
      [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: '' } }],
      '2026-12-03T01:00:00.000Z',
      `${ROOT}/示例项目`,
      D,
    ),
  ].join('\n'),
}

t.onSpawn = (c) => {
  if (c.file === '/usr/bin/find')
    return {
      stdout: `${TR}/-w-示例项目/${A}.jsonl\n${TR}/-w-其他/${B}.jsonl\n${TR}/-w-示例项目/${C}.jsonl\n${TR}/-w-示例项目/not-a-session.jsonl\n${TR}/-w-示例项目/${D}.jsonl\n`,
    }
  const path = c.args[c.args.length - 1]
  const id = path.slice(path.lastIndexOf('/') + 1, -6)
  if (!transcripts[id]) return { stderr: `sed: ${path}: No such file or directory`, code: 1 }
  return { stdout: transcripts[id] }
}

test('weekSessions：只看第二层，本期有输入、工作目录在工作区里的会话，计数与第一条只算本期和本会话', async () => {
  const since = Date.parse('2026-11-27T00:00:00.000Z')
  const list = await weekSessions(since, await workspaceRoots())
  assert.deepEqual(list, [
    {
      id: A,
      project: '示例项目',
      title: '整理稿件',
      firstAt: Date.parse('2026-12-01T01:00:00.000Z'),
      count: 2,
      first: '这周第一条\n第二行',
    },
    {
      id: D,
      project: '示例项目',
      title: '分叉出来的会话',
      firstAt: Date.parse('2026-12-03T01:00:00.000Z'),
      count: 1,
      first: '[图片]',
    },
  ])
  const findCall = t.spawns.find((s) => s.file === '/usr/bin/find')!
  assert.deepEqual(findCall.args.slice(0, 6), [TR, '-mindepth', '2', '-maxdepth', '2', '-name'])
  const sed = t.spawns.find((s) => s.file === '/usr/bin/sed' && s.args[5].endsWith(`${A}.jsonl`))!
  assert.deepEqual(sed.args, [
    '-n',
    '-E',
    '-e',
    TRANSCRIPT_SED_SCRIPT,
    '--',
    `${TR}/-w-示例项目/${A}.jsonl`,
  ])
  assert.equal(
    TRANSCRIPT_SED_SCRIPT,
    '/"role":"user","content":("|\\[\\{"type":"(text|image)")|"type":"custom-title"/{s/"data":"([^"\\\\]|\\\\.)*"/"data":""/g;p;}',
  )
})

test('sed 退出码不为 0 时报错，带上 stderr', async () => {
  const onSpawn = t.onSpawn
  t.onSpawn = (c) =>
    c.file === '/usr/bin/sed'
      ? { stderr: 'sed: x: Operation not permitted\n', code: 1 }
      : onSpawn(c)
  await assert.rejects(() => sessionPrompts(A), /读取会话记录失败：sed: x: Operation not permitted/)
  t.onSpawn = (c) => (c.file === '/usr/bin/sed' ? { code: 2 } : onSpawn(c))
  await assert.rejects(() => sessionPrompts(A), /sed 退出码 2/)
  t.onSpawn = onSpawn
})

test('sessionPrompts：标题、工作目录与全部输入，每条最多 800 字；id 不是 UUID 或找不到时报错', async () => {
  const out = await sessionPrompts(A)
  const lines = out.split('\n')
  assert.equal(lines[0], '会话：整理稿件')
  assert.equal(lines[1], `工作目录：${ROOT}/示例项目`)
  assert.equal(lines[2], '用户输入 3 次：')
  assert.ok(out.includes('x'.repeat(800) + '……'))
  assert.ok(!out.includes('x'.repeat(801)))
  await assert.rejects(() => sessionPrompts('../../etc/passwd'), /UUID/)
  await assert.rejects(() => sessionPrompts(C), /没有找到这个会话/)
})

test('sessionPrompts：只列本会话的输入，写明复制自其他会话的条数与原会话 id 前 8 位', async () => {
  const lines = (await sessionPrompts(D)).split('\n')
  assert.deepEqual(lines, [
    '会话：分叉出来的会话',
    `工作目录：${ROOT}/示例项目`,
    '另有 2 条输入复制自会话 11111111，没有列出。',
    '用户输入 1 次：',
    `[${lines[4].slice(1, 12)}] [图片]`,
  ])
})
