import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dueDigest, lastSevenDays, notesDigest, weekDigest, weekRange } from './weekDigest'
import { defaultStages, type FocusSession, type NoteEntry, type Project } from '@/data/types'

const at = (iso: string) => new Date(iso).getTime()
const NOW = new Date('2026-11-25T16:00:00') // 周三

const project = (id: string, title: string, extra: Partial<Project> = {}): Project => ({
  id,
  title,
  description: '',
  status: 'active',
  color: 'oklch(0.72 0.15 264)',
  stage: 'literature',
  stages: defaultStages(),
  startDate: '2026-11-01',
  collaborators: [],
  todos: [],
  notes: '',
  archived: false,
  createdAt: '',
  updatedAt: '',
  ...extra,
})

const session = (
  start: string,
  minutes: number,
  extra: Partial<FocusSession> = {},
): FocusSession => ({
  id: `${start}-${minutes}`,
  plannedMin: minutes,
  startedAt: at(start),
  endedAt: at(start) + minutes * 60_000,
  completed: true,
  ...extra,
})

test('weekRange：一周从周一 00:00 开始，周日也属于这一周', () => {
  const w = weekRange(NOW)
  assert.equal(w.start.getTime(), at('2026-11-23T00:00:00'))
  assert.equal(w.end.getTime(), at('2026-11-30T00:00:00'))
  assert.equal(w.prevStart.getTime(), at('2026-11-16T00:00:00'))
  assert.equal(
    weekRange(new Date('2026-11-29T23:00:00')).start.getTime(),
    at('2026-11-23T00:00:00'),
  )
})

const note = (
  id: string,
  date: string,
  text: string,
  extra: Partial<NoteEntry> = {},
): NoteEntry => ({
  id,
  date,
  text,
  level: 0,
  createdAt: '',
  updatedAt: '',
  ...extra,
})

test('weekDigest：按开始时刻归周；项目的专注、完成、笔记、下一个截止；不属于项目的专注单列', () => {
  const projects = [
    project('p1', '示例项目', {
      folder: '/Users/me/Documents/Projects/proj-a',
      todos: [
        { id: 't2', title: '写 Method', endDate: '2026-12-02', done: false, stage: 'literature' },
        { id: 't3', title: '逾期的', endDate: '2026-11-20', done: false, stage: 'literature' },
        {
          id: 'd1',
          title: '本周完成',
          endDate: '',
          done: true,
          doneAt: '2026-11-24T10:00:00',
          stage: 'literature',
        },
        {
          id: 'd2',
          title: '上周完成',
          endDate: '',
          done: true,
          doneAt: '2026-11-21T10:00:00',
          stage: 'literature',
        },
      ],
    }),
    project('p2', '没有动静的项目'),
    project('p3', '归档的', { archived: true }),
  ]
  const sessions = [
    session('2026-11-22T23:30:00', 60, { projectId: 'p1', todoId: 't1', todoTitle: '上周的事' }),
    session('2026-11-23T00:00:00', 90, { projectId: 'p1', todoId: 't2', todoTitle: '写 Method' }),
    session('2026-11-24T09:00:00', 30, { projectId: 'p1' }),
    session('2026-11-24T20:00:00', 120, { label: '英语', manual: true }),
    session('2026-11-25T08:00:00', 30),
    session('2026-11-25T09:00:00', 30, { projectId: 'p3' }),
  ]
  const notes = [
    note('n1', '2026-11-24', '方法部分先写参与者', { projectId: 'p1' }),
    note('n2', '2026-11-24', '招募渠道', { level: 1 }),
    note('n3', '2026-11-24', '随手一记'),
    note('n4', '2026-11-22', '上周的笔记', { projectId: 'p1' }),
  ]
  const d = weekDigest(projects, sessions, notes, weekRange(NOW))
  assert.equal(d.totalMinutes, 300)
  assert.equal(d.prevTotalMinutes, 60)
  assert.deepEqual(
    d.projects.map((p) => p.name),
    ['示例项目', '没有动静的项目'],
  )
  const p1 = d.projects[0]
  assert.equal(p1.folder, '/Users/me/Documents/Projects/proj-a')
  assert.deepEqual([p1.minutes, p1.prevMinutes], [120, 60])
  assert.deepEqual(p1.topTasks, [{ title: '写 Method', minutes: 90 }])
  assert.deepEqual(p1.done, [{ title: '本周完成', at: '11月24日' }])
  assert.deepEqual(p1.notes, ['方法部分先写参与者\n  招募渠道'])
  assert.deepEqual(p1.nextDue, { title: '逾期的', date: '2026-11-20' })
  assert.deepEqual(d.projects[1].notes, [])
  assert.deepEqual(d.others, [
    { name: '英语', minutes: 120, prevMinutes: 0 },
    { name: '自由专注', minutes: 30, prevMinutes: 0 },
    { name: '归档的', minutes: 30, prevMinutes: 0 },
  ])
  assert.deepEqual(d.looseNotes, ['随手一记'])
})

test('dueDigest：两周内到期与已逾期按日期排列，归档项目不计', () => {
  const projects = [
    project('p1', '示例项目', {
      todos: [
        { id: 'a', title: '逾期的', endDate: '2026-11-20', done: false, stage: 'literature' },
        { id: 'b', title: '两周后', endDate: '2026-12-10', done: false, stage: 'literature' },
        { id: 'c', title: '下周的', endDate: '2026-12-02', done: false, stage: 'literature' },
        { id: 'd', title: '完成了', endDate: '2026-11-26', done: true, stage: 'literature' },
      ],
    }),
    project('p2', '归档的', {
      archived: true,
      todos: [
        { id: 'g', title: '不该出现', endDate: '2026-11-26', done: false, stage: 'literature' },
      ],
    }),
  ]
  const inbox = [{ id: 'i', title: '交房租', endDate: '2026-12-01', done: false, stage: '' }]
  assert.deepEqual(dueDigest({ projects, inbox }, NOW), [
    '示例项目：逾期的，截止 2026-11-20（已逾期）',
    '交房租，截止 2026-12-01',
    '示例项目：下周的，截止 2026-12-02',
  ])
})

test('notesDigest：本周有文字的笔记条数，发送次数按目录名统计', () => {
  const sentNote = (
    date: string,
    text: string,
    sent: NoteEntry['sent'] = undefined,
  ): NoteEntry => ({
    id: `${date}${text}`,
    date,
    text,
    level: 0,
    createdAt: '',
    updatedAt: '',
    ...(sent ? { sent } : {}),
  })
  const notes = [
    sentNote('2026-11-23', '周一的想法', [
      { at: at('2026-11-23T10:00:00'), folder: '/w/proj-a', prompt: 'p' },
    ]),
    sentNote('2026-11-24', ''),
    sentNote('2026-11-25', '今天', [
      { at: at('2026-11-25T10:00:00'), folder: '/w/proj-a', prompt: 'p' },
      { at: at('2026-11-25T11:00:00'), folder: '/w/todo web', prompt: 'p' },
    ]),
    sentNote('2026-11-20', '上周', [
      { at: at('2026-11-20T10:00:00'), folder: '/w/proj-a', prompt: 'p' },
    ]),
  ]
  const w = weekRange(NOW)
  assert.deepEqual(notesDigest(notes, w.start, w.end), {
    count: 2,
    sent: ['proj-a 2 次', 'todo web 1 次'],
  })
})

test('lastSevenDays：现在往前 7×24 小时，再之前 7×24 小时', () => {
  const r = lastSevenDays(NOW)
  assert.equal(r.end.getTime(), NOW.getTime())
  assert.equal(NOW.getTime() - r.start.getTime(), 7 * 24 * 3600 * 1000)
  assert.equal(r.start.getTime() - r.prevStart.getTime(), 7 * 24 * 3600 * 1000)
})
