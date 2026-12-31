import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCaptureInput, parseCaptured } from './capturePrompt'

const projects = [
  { id: 'a', title: '访谈研究', description: '' },
  { id: 'b', title: '系统综述', description: '两位\n作者' },
]

test('buildCaptureInput：项目用序号，日期表从今天开始并带星期', () => {
  const input = buildCaptureInput('记得发消息', projects, new Date(2026, 11, 31))
  assert.ok(input.includes('P1 访谈研究\nP2 系统综述（两位 作者）'))
  assert.ok(input.includes('2026-12-31 周四（今天）\n2027-01-01 周五'))
  assert.ok(input.includes('<用户说的话>\n记得发消息\n'))
})

test('parseCaptured：序号换回项目 id，没有项目、日期、优先级的为空', () => {
  assert.deepEqual(
    parseCaptured(
      [
        { title: ' 给老师发消息 ', project: 'P2', due: '2027-01-15', priority: 'high', notes: '' },
        { title: '买牛奶', project: null, due: null, priority: null },
      ],
      projects,
    ),
    [
      {
        title: '给老师发消息',
        projectId: 'b',
        endDate: '2027-01-15',
        priority: 'high',
        notes: '',
      },
      { title: '买牛奶', projectId: null, endDate: '', priority: null, notes: '' },
    ],
  )
  assert.deepEqual(parseCaptured([], projects), [])
})

test('parseCaptured：不认识的项目、无效日期、空任务名都报错', () => {
  const ok = { title: 'x', project: null, due: null, priority: null }
  for (const bad of [
    { ...ok, project: 'P9' },
    { ...ok, due: '2027-02-30' },
    { ...ok, due: '下周三' },
    { ...ok, title: ' ' },
    { ...ok, priority: '急' },
  ])
    assert.throws(() => parseCaptured([bad], projects), /结果不完整/)
  assert.throws(() => parseCaptured({ tasks: [] }, projects), /结果不完整/)
})
