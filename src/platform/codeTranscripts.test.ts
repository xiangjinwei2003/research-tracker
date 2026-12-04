import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setDesktop } from './desktop'
import { TestDesktop } from './testDesktop'
import { workspaceRoots } from './workspace'
import { sessionPrompts, weekSessions } from './codeTranscripts'

const ROOT = '/Users/me/Documents/Projects'
const TR = '/Users/me/.claude/projects'
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const C = '33333333-3333-4333-8333-333333333333'

const t = new TestDesktop()
  .dir(`${ROOT}/示例项目`)
  .file(`${TR}/-w-示例项目/${A}.jsonl`, '')
  .file(`${TR}/-w-其他/${B}.jsonl`, '')
setDesktop(t.desktop())

const input = (text: string, at: string, cwd: string) =>
  JSON.stringify({
    type: 'user',
    timestamp: at,
    cwd,
    origin: { kind: 'human' },
    message: { role: 'user', content: text },
  })

const transcripts: Record<string, string> = {
  [A]: [
    input('上周的输入', '2026-11-20T01:00:00.000Z', `${ROOT}/示例项目`),
    JSON.stringify({ type: 'custom-title', customTitle: '整理稿件' }),
    input('这周第一条\n第二行', '2026-12-01T01:00:00.000Z', `${ROOT}/示例项目`),
    input('x'.repeat(900), '2026-12-02T01:00:00.000Z', `${ROOT}/示例项目`),
  ].join('\n'),
  [B]: input('工作区外的会话', '2026-12-01T01:00:00.000Z', '/Users/me/Downloads'),
  [C]: input('只有旧输入', '2026-11-01T01:00:00.000Z', `${ROOT}/示例项目`),
}

t.onSpawn = (c) => {
  if (c.file === '/usr/bin/find')
    return {
      stdout: `${TR}/-w-示例项目/${A}.jsonl\n${TR}/-w-其他/${B}.jsonl\n${TR}/-w-示例项目/${C}.jsonl\n${TR}/-w-示例项目/not-a-session.jsonl\n`,
    }
  const path = c.args[c.args.length - 1]
  const id = path.slice(path.lastIndexOf('/') + 1, -6)
  return transcripts[id] ? { stdout: transcripts[id] } : { code: 1 }
}

test('weekSessions：只看第二层，本期有输入、工作目录在工作区里的会话，计数与第一条只算本期', async () => {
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
  ])
  const find = t.spawns.find((s) => s.file === '/usr/bin/find')!
  assert.deepEqual(find.args.slice(0, 6), [TR, '-mindepth', '2', '-maxdepth', '2', '-name'])
  const grep = t.spawns.find((s) => s.file === '/usr/bin/grep')!
  assert.deepEqual(grep.args.slice(0, 3), ['-h', '-F', '-e'])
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
