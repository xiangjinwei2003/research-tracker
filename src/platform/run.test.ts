import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setDesktop } from './desktop'
import { RUN_CONCURRENCY, runCommand } from './run'
import { TestDesktop } from './testDesktop'

const t = new TestDesktop()
setDesktop(t.desktop())
const opts = { timeoutMs: 1000, maxBytes: 1000 }

test('参数数组原样交给 spawn，返回输出与退出码', async () => {
  t.onSpawn = () => ({ stdout: ['第一段', '第二段'], stderr: '提示', code: 3 })
  const res = await runCommand('/usr/bin/grep', ['-e', '; rm -rf ~'], { ...opts, cwd: '/w' })
  assert.deepEqual(res, { stdout: '第一段第二段', stderr: '提示', code: 3, truncated: false })
  assert.deepEqual(t.spawns.at(-1), {
    file: '/usr/bin/grep',
    args: ['-e', '; rm -rf ~'],
    cwd: '/w',
  })
})

test('输出超过上限时结束子进程，返回不超过上限的部分并标记 truncated', async () => {
  t.onSpawn = () => ({ stdout: ['ab', '中文中文'] })
  const res = await runCommand('/bin/x', [], { ...opts, maxBytes: 6 })
  assert.equal(res.truncated, true)
  assert.equal(res.stdout, 'ab中')
})

test('超时、中止与启动失败都报错', async () => {
  t.onSpawn = () => 'hang'
  await assert.rejects(
    () => runCommand('/usr/bin/find', [], { ...opts, timeoutMs: 20 }),
    /find 超过 0 秒没有结束/,
  )
  const ctl = new AbortController()
  const p = runCommand('/usr/bin/find', [], { ...opts, signal: ctl.signal })
  ctl.abort()
  await assert.rejects(() => p, /已停止/)
  await assert.rejects(() => runCommand('/x', [], { ...opts, signal: ctl.signal }), /已停止/)
  t.onSpawn = () => new Error('EAGAIN: too many processes')
  await assert.rejects(() => runCommand('/x', [], opts), /EAGAIN/)
})

test(`同时运行的子进程不超过 ${RUN_CONCURRENCY} 个`, async () => {
  const before = t.spawns.length
  t.onSpawn = () => 'hang'
  const ctl = new AbortController()
  const all = Array.from({ length: RUN_CONCURRENCY + 2 }, () =>
    runCommand('/x', [], { ...opts, signal: ctl.signal }).catch((e: Error) => e.message),
  )
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(t.spawns.length - before, RUN_CONCURRENCY)
  ctl.abort()
  assert.deepEqual(new Set(await Promise.all(all)), new Set(['已停止']))
  t.onSpawn = () => ({ stdout: 'ok' })
  assert.equal((await runCommand('/x', [], opts)).stdout, 'ok')
})
