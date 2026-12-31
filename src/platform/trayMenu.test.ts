import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setLocale, t } from '@/i18n'
import { trayMenu, trayTitle } from './trayMenu'
import type { ActiveTimer } from '@/data/types'

const timer: ActiveTimer = {
  startedAt: 1_000_000,
  plannedMin: 30,
  todoTitle: '整理访谈记录',
  projectTitle: '示例项目',
  projectId: 'p1',
}

test('菜单栏：空闲时可开始专注，计时中显示任务名、结束与放弃；标题是剩余时间', () => {
  setLocale('zh')
  const calls: string[] = []
  const act = {
    start: (m: number) => calls.push(`start ${m}`),
    finish: () => calls.push('finish'),
    discard: () => calls.push('discard'),
    quickNote: () => calls.push('note'),
    open: () => calls.push('open'),
  }
  const idle = trayMenu(null, act)
  assert.deepEqual(
    idle.map((i) => i.label ?? i.type),
    ['专注 30 分钟', '专注 1 小时', 'separator', t('note.add'), '打开 Research Tracker'],
  )
  idle[1].click?.({})
  idle[3].click?.({})
  const running = trayMenu(timer, act)
  assert.deepEqual(
    running.slice(0, 3).map((i) => i.label ?? i.type),
    ['整理访谈记录', '结束', '放弃'],
  )
  assert.equal(running[0].enabled, false)
  running[1].click?.({})
  assert.deepEqual(calls, ['start 60', 'note', 'finish'])
  assert.equal(trayTitle(null, 0), '')
  assert.equal(trayTitle(timer, 1_000_000 + 60_000), '29:00')
})
