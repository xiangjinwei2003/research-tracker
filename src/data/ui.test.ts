import { test } from 'node:test'
import assert from 'node:assert/strict'

// 笔记栏是否固定存在 localStorage，模块加载时读取，先准备好。
const mem = new Map<string, string>([['research-tracker.notes-pinned', '1']])
;(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
}
const { useUi, takeNoteFocus } = await import('./ui')

test('笔记栏：读出上次的偏好，切换时写回', () => {
  assert.equal(useUi.getState().notesPinned, true)
  useUi.getState().toggleNotesPinned()
  assert.equal(useUi.getState().notesPinned, false)
  assert.equal(mem.get('research-tracker.notes-pinned'), '0')
})

test('分区与项目详情', () => {
  useUi.getState().goTo('notes')
  assert.equal(useUi.getState().tab, 'notes')
  useUi.getState().openProject('p1')
  assert.equal(useUi.getState().editingProjectId, 'p1')
  useUi.getState().closeProject()
  assert.equal(useUi.getState().editingProjectId, null)
})

test('任务详情', () => {
  useUi.getState().openTodo('t1')
  assert.equal(useUi.getState().editingTodoId, 't1')
  useUi.getState().closeTodo()
  assert.equal(useUi.getState().editingTodoId, null)
})

test('记笔记的焦点请求：每次请求序号加一，请求只能取走一次', () => {
  const before = useUi.getState().noteFocusTick
  assert.equal(takeNoteFocus(), false)
  useUi.getState().requestNoteFocus()
  assert.equal(useUi.getState().noteFocusTick, before + 1)
  assert.equal(takeNoteFocus(), true)
  assert.equal(takeNoteFocus(), false)
})
