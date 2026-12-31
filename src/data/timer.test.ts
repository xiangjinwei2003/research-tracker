import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fmtCountdown, timerEnd, timerSubject, timerRemaining } from './timer'
import type { ActiveTimer } from './types'

const timer: ActiveTimer = {
  startedAt: 1_000_000,
  plannedMin: 30,
  todoTitle: '整理访谈记录',
  projectTitle: '示例项目',
  projectId: 'p1',
}

test('倒计时文字与剩余时间：夹在 0 与计划时长之间', () => {
  assert.equal(fmtCountdown(309_000), '05:09')
  assert.equal(fmtCountdown(-5), '00:00')
  assert.equal(timerEnd(timer), 1_000_000 + 30 * 60_000)
  assert.equal(timerRemaining(timer, 1_000_000 - 2_000), 30 * 60_000)
  assert.equal(timerRemaining(timer, 1_000_000 + 60_000), 29 * 60_000)
  assert.equal(timerRemaining(timer, 1_000_000 + 31 * 60_000), 0)
})

test('计时名称：任务，否则项目，否则没有', () => {
  assert.equal(timerSubject(timer), '整理访谈记录')
  assert.equal(timerSubject({ ...timer, todoTitle: '  ' }), '示例项目')
  assert.equal(timerSubject({ startedAt: 1, plannedMin: 30 }), null)
})
