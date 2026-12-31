import { test } from 'node:test'
import assert from 'node:assert/strict'
import { t } from '@/i18n'
import { sampleError } from './sample'

test('调用失败的说明：没有授权与账号不能用时这次打开期间不再提供，其余可以重试', () => {
  assert.deepEqual(sampleError({ code: 'rate_limited', reason: 'usage_limit' }), {
    message: t('ai.usageLimit'),
    fatal: false,
  })
  assert.equal(sampleError({ code: 'rate_limited' }).message, t('ai.rateLimited'))
  assert.equal(sampleError({ code: 'not_granted' }).fatal, true)
  assert.equal(sampleError({ code: 'sampling_disabled' }).fatal, true)
  assert.equal(sampleError({ code: 'upstream_error' }).fatal, false)
  assert.equal(sampleError({ code: 'tools_unavailable' }).message, t('ai.noTools'))
  assert.equal(sampleError(new Error('x')).message, t('ai.failed'))
  assert.equal(sampleError(undefined).fatal, false)
})
