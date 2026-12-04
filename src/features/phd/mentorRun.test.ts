import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setDesktop } from '@/platform/desktop'
import { TestDesktop } from '@/platform/testDesktop'
import { SETTINGS_FILE } from '@/platform/settings'
import type { SampleFn } from '@/platform/sample'
import { useStore } from '@/data/store'
import { MENTOR_MODEL } from './mentorPrompt'
import { ReplyParseError, replyToReview, runReview, type ReviewProgress } from './mentorRun'

const ROOT = '/Users/me/Documents/Projects'
const t = new TestDesktop()
  .file(`${ROOT}/示例项目/docs/a.md`, '# 稿件\n引言写完了')
  .file(`${ROOT}/计划/当前状态.md`, '# 当前状态\n每周 18 小时')
  .dir('/Users/me/.claude/projects')
  .file('/Users/me/.ssh/id', '私钥')
setDesktop(t.desktop())
t.onSpawn = (c) =>
  c.file === '/usr/bin/find' && c.args.includes('-exec')
    ? { stdout: `1764800000\t30\t${ROOT}/示例项目/docs/a.md\n` }
    : {}

const goal = { text: '申请到博士全额奖学金', deadline: '2027-09' }
const NOW = new Date(2026, 11, 4, 16, 0)

const result = {
  status: '有风险',
  verdict: '我判断稿件有进展，但投入分散。',
  issues: [],
  next: [],
  checks: [],
  learning: '',
  projects: [],
  gaps: [],
  questions: [],
}

interface Call {
  input: Claude.sample.SampleInput
  options: Claude.sample.SampleOptions
  toolResults: unknown[]
}

function fakeSample(reply: string, tools = true): { sample: SampleFn; calls: Call[] } {
  const calls: Call[] = []
  const fn = async (
    input: Claude.sample.SampleInput,
    options: Claude.sample.SampleOptions = {},
  ) => {
    const call: Call = { input, options, toolResults: [] }
    calls.push(call)
    const ctx = { signal: new AbortController().signal }
    const byName = (n: string) => options.tools!.find((x) => x.name === n)!
    call.toolResults.push(await byName('read_file').execute({ path: '示例项目/docs/a.md' }, ctx))
    try {
      await byName('read_file').execute({ path: '../../.ssh/id' }, ctx)
    } catch (err) {
      call.toolResults.push((err as Error).message)
    }
    options.onText?.({ text: reply, delta: reply })
    return {
      text: reply,
      truncated: false,
      modelTierApplied: 'complex' as const,
      modelApplied: MENTOR_MODEL,
    }
  }
  fn.limits = async () => ({ maxPromptBytes: 262144, ...(tools ? { tools: { maxCount: 8 } } : {}) })
  return { sample: fn as unknown as SampleFn, calls }
}

test('没有目标时报错，不调用 Claude；不能用工具时报错', async () => {
  const { sample, calls } = fakeSample('')
  const signal = new AbortController().signal
  await assert.rejects(
    () => runReview({ sample, signal, onProgress: () => {}, now: NOW }),
    /先设定申请目标/,
  )
  t.file(SETTINGS_FILE.replace('~', t.home), JSON.stringify({ goal }))
  const noTools = fakeSample('', false)
  await assert.rejects(
    () => runReview({ sample: noTools.sample, signal, onProgress: () => {}, now: NOW }),
    /请更新 Claude 桌面应用/,
  )
  assert.equal(calls.length + noTools.calls.length, 0)
})

test('runReview：汇总材料、指定模型与工具、记下读过的内容，返回评估（不写 store）', async () => {
  const { sample, calls } = fakeSample(`我先读稿件。\n\n${JSON.stringify(result)}`)
  const progress: ReviewProgress[] = []
  const review = await runReview({
    sample,
    signal: new AbortController().signal,
    onProgress: (p) => progress.push(p),
    now: NOW,
  })
  const { options, input, toolResults } = calls[0]
  assert.equal(options.model, MENTOR_MODEL)
  assert.equal(options.modelTier, 'complex')
  assert.equal(options.effort, 'high')
  assert.equal(options.cache, undefined)
  assert.deepEqual(
    options.tools!.map((x) => x.name),
    ['list_dir', 'read_file', 'search', 'git_log', 'git_show', 'session_prompts'],
  )
  assert.ok((input as string).includes('## 工作区改动'))
  assert.ok((input as string).includes('- docs/a.md'))
  assert.match(toolResults[0] as string, /^路径：示例项目\/docs\/a\.md；.*\n# 稿件\n引言写完了$/)
  assert.equal(toolResults[1], '只能读取工作区里的文件')
  assert.deepEqual(progress[0], { phase: 'gathering' })
  assert.deepEqual(progress.at(-1), {
    phase: 'reading',
    activity: '读取 ../../.ssh/id',
    reads: 2,
  })
  assert.equal(review.model, MENTOR_MODEL)
  assert.equal(review.tier, 'complex')
  assert.equal(review.createdAt, NOW.toISOString())
  assert.equal(new Date(review.createdAt).getTime() - new Date(review.from).getTime(), 7 * 864e5)
  assert.deepEqual(review.sources, {
    planDir: '计划',
    changedFiles: 1,
    commits: 0,
    sessions: 0,
    reads: ['读取 示例项目/docs/a.md', '读取 ../../.ssh/id'],
  })
  assert.equal(review.result.status, '有风险')
  assert.equal(useStore.getState().reviews.length, 0)
})

test('runReview：回复里取不出合法结果时，错误带上原始回复', async () => {
  const { sample } = fakeSample('读完了，但没有给 JSON')
  await assert.rejects(
    () =>
      runReview({ sample, signal: new AbortController().signal, onProgress: () => {}, now: NOW }),
    (err: unknown) => err instanceof ReplyParseError && err.raw === '读完了，但没有给 JSON',
  )
})

test('replyToReview：一组对话，最后一条是用户；流式文字交给 onText；工具范围用评估的范围', async () => {
  const { sample, calls } = fakeSample('我调整安排：下周先交引言。')
  const texts: string[] = []
  const activities: string[] = []
  const answer = await replyToReview({
    sample,
    review: {
      id: 'r1',
      createdAt: NOW.toISOString(),
      from: new Date(NOW.getTime() - 7 * 864e5).toISOString(),
      model: MENTOR_MODEL,
      tier: 'complex',
      sources: { planDir: '计划', reads: [] },
      result: { ...result, status: '有风险' },
      thread: [{ role: 'user', text: '我这周在考试', at: NOW.toISOString() }],
    },
    signal: new AbortController().signal,
    onText: (x) => texts.push(x),
    onActivity: (a) => activities.push(a),
    now: NOW,
  })
  assert.equal(answer, '我调整安排：下周先交引言。')
  assert.deepEqual(texts, [answer])
  assert.equal(activities[0], '读取 示例项目/docs/a.md')
  const turns = calls[0].input as Claude.sample.SampleMessage[]
  assert.deepEqual(
    turns.map((x) => x.role),
    ['user', 'user'],
  )
  assert.ok((turns[0].content as string).includes('## 申请计划\n目录：计划'))
  assert.equal(calls[0].options.model, MENTOR_MODEL)
})
