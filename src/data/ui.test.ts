import { test } from 'node:test'
import assert from 'node:assert/strict'

// 笔记栏是否固定存在 localStorage，模块加载时读取，先准备好。
const mem = new Map<string, string>([['research-tracker.notes-pinned', '1']])
;(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
}
const { useUi, takeNoteFocus, openProject, openTodo } = await import('./ui')

test('笔记栏：读出上次的偏好，切换时写回', () => {
  assert.equal(useUi.getState().notesPinned, true)
  useUi.getState().toggleNotesPinned()
  assert.equal(useUi.getState().notesPinned, false)
  assert.equal(mem.get('research-tracker.notes-pinned'), '0')
})

test('分区', () => {
  useUi.getState().goTo('notes')
  assert.equal(useUi.getState().tab, 'notes')
})

test('对话框：从项目里打开任务，关闭任务后回到项目', () => {
  openProject('p1')
  const project = useUi.getState().dialog
  assert.deepEqual(project, { kind: 'project', id: 'p1' })
  openTodo('t1')
  const todo = useUi.getState().dialog
  assert.deepEqual(todo, { kind: 'todo', id: 't1' })
  assert.ok(todo && project)
  useUi.getState().close(todo)
  assert.equal(useUi.getState().dialog, project)
  useUi.getState().close(project)
  assert.equal(useUi.getState().dialog, null)
})

test('对话框：离开动画期间换成了别的对话框，旧的关闭通知不影响新的', () => {
  openProject('p1')
  const old = useUi.getState().dialog
  useUi.getState().open({ kind: 'settings' })
  assert.ok(old)
  useUi.getState().close(old)
  assert.deepEqual(useUi.getState().dialog, { kind: 'settings' })
  useUi.setState({ dialog: null, back: null })
})

test('记笔记的焦点请求：每次请求序号加一，请求只能取走一次', () => {
  const before = useUi.getState().noteFocusTick
  assert.equal(takeNoteFocus(), false)
  useUi.getState().requestNoteFocus()
  assert.equal(useUi.getState().noteFocusTick, before + 1)
  assert.equal(takeNoteFocus(), true)
  assert.equal(takeNoteFocus(), false)
})
