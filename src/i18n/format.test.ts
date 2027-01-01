import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { clock, dayTitle, dueText, duration, monthDay, signedPercent } from './format'
import { setLocale } from './index'

beforeEach(() => setLocale('zh'))

test('日期与时刻按语言显示', () => {
  assert.equal(monthDay('2026-12-31'), '12月31日')
  assert.equal(dayTitle('2026-11-25'), '11月25日 周三')
  assert.equal(monthDay(''), '')
  assert.equal(clock(new Date(2026, 0, 1, 9, 5).getTime()), '09:05')
  setLocale('en')
  assert.equal(monthDay('2026-12-31'), 'Dec 31')
  assert.equal(dayTitle('2026-11-25'), 'Wed, Nov 25')
})

test('截止日期：逾期、今天、明天、本周、下周、更远、没有', () => {
  const today = '2026-10-07' // 周三
  assert.deepEqual(dueText('2026-10-04', today), { text: '逾期3天', tone: 'overdue' })
  assert.deepEqual(dueText('2026-10-07', today), { text: '今天', tone: 'today' })
  assert.deepEqual(dueText('2026-10-08', today), { text: '明天', tone: 'soon' })
  assert.deepEqual(dueText('2026-10-10', today), { text: '周六', tone: 'soon' })
  assert.deepEqual(dueText('2026-10-12', today), { text: '下周一', tone: 'soon' })
  assert.deepEqual(dueText('2026-10-19', today), { text: '10月19日', tone: 'soon' })
  assert.deepEqual(dueText('2026-11-02', today), { text: '11月2日', tone: 'later' })
  assert.equal(dueText('', today), null)
  setLocale('en')
  assert.equal(dueText('2026-10-06', today)?.text, '1 day late')
  assert.equal(dueText('2026-10-04', today)?.text, '3 days late')
})

test('时长：不足一小时、小数、整数小时', () => {
  assert.equal(duration(45), '45 分钟')
  assert.equal(duration(90), '1.5 小时')
  assert.equal(duration(120), '2 小时')
  setLocale('en')
  assert.equal(duration(90), '1.5 h')
})

test('百分比变化：负号是 U+2212，零不带符号', () => {
  assert.equal(signedPercent(12), '+12%')
  assert.equal(signedPercent(-38), '\u221238%')
  assert.equal(signedPercent(0), '0%')
})
