import { test } from 'node:test'
import assert from 'node:assert/strict'

// calendarSync 会加载 store（网页版用 localStorage），先补上最小实现。
const mem = new Map<string, string>()
;(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
}
const { t } = await import('@/i18n')
const { outcomeOf, parseCalendarSettings } = await import('./calendarSync')

test('outcomeOf：成功、缺少地址、删除、未配置存储、带说明的错误、非 JSON 的错误页', () => {
  assert.deepEqual(outcomeOf('PUT', { status: 200, text: '{"url":"https://a/b.ics"}' }), {
    kind: 'ok',
    icsUrl: 'https://a/b.ics',
  })
  assert.deepEqual(outcomeOf('PUT', { status: 200, text: '{}' }), {
    kind: 'error',
    message: t('calendar.noUrl'),
  })
  assert.deepEqual(outcomeOf('DELETE', { status: 204, text: '' }), { kind: 'ok' })
  assert.deepEqual(
    outcomeOf('PUT', {
      status: 503,
      text: '{"error":"storage-not-configured","message":"缺少 KV_REST_API_URL"}',
    }),
    {
      kind: 'unconfigured',
      message: '缺少 KV_REST_API_URL',
    },
  )
  assert.deepEqual(
    outcomeOf('PUT', { status: 401, text: '{"error":"forbidden","message":"写入密钥不对"}' }),
    {
      kind: 'error',
      message: 'HTTP 401 写入密钥不对',
    },
  )
  assert.deepEqual(outcomeOf('PUT', { status: 404, text: '<html>Not Found</html>' }), {
    kind: 'error',
    message: 'HTTP 404',
  })
})

test('parseCalendarSettings：缺少 id 或 key、不是 JSON 时当作没有设置', () => {
  assert.equal(parseCalendarSettings(null), null)
  assert.equal(parseCalendarSettings('{坏的'), null)
  assert.equal(parseCalendarSettings('{"id":"a"}'), null)
  assert.deepEqual(parseCalendarSettings('{"id":"a","key":"b","enabled":true,"lastSyncAt":"x"}'), {
    enabled: true,
    id: 'a',
    key: 'b',
    lastSyncAt: null,
    uploadedHash: null,
    icsUrl: null,
  })
})
