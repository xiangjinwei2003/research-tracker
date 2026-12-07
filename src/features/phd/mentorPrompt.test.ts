import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  INPUT_MAX_BYTES,
  MENTOR_MODEL,
  buildReplyTurns,
  buildReviewInput,
  deadlineText,
  extractLastJson,
  goalCountdown,
  mentorErrorMessage,
  parseMentorResult,
  weeksUntil,
} from './mentorPrompt'
import type { MentorReview } from '@/data/types'

const NOW = new Date(2026, 11, 4, 16, 0) // 2026年12月4日 周五
const FROM = new Date(2026, 10, 27, 16, 0)
const GOAL = { text: '在目标日期前申请到博士全额奖学金', deadline: '2027-09' }

const result = {
  status: '有风险',
  verdict: '我判断投入集中在工具项目。',
  issues: [{ problem: '并行项目多', impact: '稿件推进慢', advice: '停掉一个，周五前交初稿' }],
  learning: '',
  gaps: [],
  known: [{ text: '稿件在等审稿结果', source: '你说的，12月4日' }],
  questions: ['英语考试定在哪天？'],
}

test('目标倒计时：到目标月份第一天，向下取整；过了写已到目标日期', () => {
  assert.equal(MENTOR_MODEL, 'claude-opus-5-5')
  assert.equal(weeksUntil('2027-09', NOW), 38)
  assert.equal(goalCountdown('2027-09', NOW), '还有 38 周')
  assert.equal(goalCountdown('2026-12', NOW), '已到目标日期')
  assert.equal(deadlineText('2027-09'), '2027年9月')
})

test('buildReviewInput：目标、日期、范围、材料与输出格式照第 5.1 节；超过 200,000 字节时报错', () => {
  const input = buildReviewInput({ goal: GOAL, now: NOW, from: FROM, evidence: '## 申请计划\n略' })
  assert.ok(input.startsWith('你是用户的博士申请导师：'))
  assert.ok(
    input.includes(
      '计划和任务由用户自己定，具体项目由用户自己处理；你做判断、提建议，不布置任务。',
    ),
  )
  assert.ok(
    input.includes(
      '【目标】\n在目标日期前申请到博士全额奖学金\n目标日期：2027年9月。今天是 2026年12月4日（周五），距离目标日期还有 38 周。',
    ),
  )
  assert.ok(input.includes('评估用户 11月27日 至 12月4日 这 7 天的学习和进度'))
  assert.ok(input.includes('【材料】\n## 申请计划\n略\n\n【输出】'))
  assert.ok(
    input.includes(
      '只看整体：离目标的差距，时间的分配，方向，各条线所处的阶段。先给出这周最犀利的洞察和建议。',
    ),
  )
  assert.ok(input.includes('"verdict": "这周最犀利的洞察和建议，两三句"'))
  // 输出格式里没有下周安排与核对，有已知情况
  assert.ok(!input.includes('"next"') && !input.includes('"checks"'))
  assert.ok(
    input.includes('"known": [{"text": "一条影响判断的事实", "source": "你说的，12月4日"}]'),
  )
  assert.ok(
    input.includes(
      '要求：status 只用 符合进度、有风险、偏离。verdict 放这周最犀利的洞察和建议：洞察是这 7 天里对目标影响最大、用户自己最不容易看到的一点，带上最关键的一条依据；建议是针对它的一个做法，写清做什么、在什么时候之前。不写概括全周的总结，issues 不重复 verdict 说过的内容。issues 最多 3 条，按对目标的影响从大到小。gaps 最多 6 项，now 写清在推进、在等什么还是先不管。known 最多 8 条，写跨周有效、影响判断的事实：各条线的角色和阶段，在等什么，用户定下的取舍和约束（比如每周能用的时间、先不管的事、做不了的事和原因），用户说过的某个项目的用途；只写用户说过的、申请计划里写的和记录里看得到的，不写你的建议；source 写来源，用户在对话里说的写「你说的，M月d日」，申请计划里的写「申请计划，M月d日」，从记录看到的写「记录」；上次的 known 仍然成立的保留，用户纠正过的照用户说的改。questions 最多 3 个。每个字段一到三句。',
    ),
  )
  // 计划归用户：导师的建议不核对
  assert.ok(
    input.includes(
      '2. 用户的计划只有三个来源：Research Tracker 里用户建的任务和截止日期，用户在对话里说要做的事，申请计划里用户确认过、还没过期的安排。你提过的建议，用户在对话里没有说要做的，不算用户的计划：不核对，不追问，不按没做处理。',
    ),
  )
  assert.ok(
    input.includes(
      '专注记录是用户记下的时间，没记的时间看不到；提交和会话只说明做了什么、AI 做了多少，不用来估计用户花的时间，评估里不写提交次数和会话条数。',
    ),
  )
  // 取决于别人或条件的事不催
  assert.ok(
    input.includes(
      '5. 分清用户能推进的事和取决于别人或条件的事（等审稿结果、等合作者、等导师反馈、等现场安排、缺数据）。后一种只写在等什么，不催，不算落后；建议只针对用户能推进的事。用户说过做不了、不做或先不管的事，不再要求推进，除非情况变了。不知道一个项目是什么、为什么做时，先在问题里问，用户回答之前不对它下结论、不给建议。',
    ),
  )
  assert.ok(
    input.includes(
      '7. 具体项目由用户自己处理。不评论项目里的研究方法、分析、写作内容、系统功能、工具和合作分工，不给这类建议。提到某个项目时，只写它在整体里的位置：占了多少时间，对应哪项条件，阶段有没有推进。',
    ),
  )
  assert.ok(
    input.includes(
      '9. 每个问题只给一个建议，只涉及时间分配、优先顺序、方向取舍或阶段目标，写清做什么、在什么时候之前。不排日程，不指定读哪几篇论文、写哪一节、做哪个功能，不写字数。建议由用户决定是否采纳，下一次评估不核对。\n10. 不清楚的事放进问题里问用户，只问答案会改变判断的。\n\n【工具】',
    ),
  )
  assert.ok(!input.includes('"projects"'))
  // 旧提示词里核对安排、维护申请计划文件的要求不再出现
  for (const old of ['下周安排', '改后的安排', 'AGENTS.md', '当前状态长期没有更新'])
    assert.ok(!input.includes(old), old)
  assert.ok(
    input.includes(
      '调用工具前后不写说明文字。\n搜索要限定在一个项目或目录里。工具都是只读的：你不能改文件，不要承诺改文件或在之后同步什么，也不要让用户去维护某个文件。读文件是为了弄清做了什么、到了哪个阶段；不根据文件或目录在不在判断进度。\n\n【写法】\n用中文。判断带主体，写「我认为」「我判断」。数字写原始值。写用户看得懂的话：项目用项目名，不写文件路径和文件名，不引用 Claude Code 会话的原话和提交信息。',
    ),
  )
  assert.ok(input.endsWith('每个字段一到三句。'))
  assert.throws(
    () =>
      buildReviewInput({ goal: GOAL, now: NOW, from: FROM, evidence: 'x'.repeat(INPUT_MAX_BYTES) }),
    /超过 200000 字节/,
  )
})

const review = (thread: MentorReview['thread']): MentorReview => ({
  id: 'r1',
  createdAt: NOW.toISOString(),
  from: FROM.toISOString(),
  model: MENTOR_MODEL,
  tier: 'complex',
  sources: { planDir: '计划', reads: [], problems: [] },
  result: parseMentorResult(result),
  thread,
})

test('buildReplyTurns：第一条是身份、要求、目标、申请计划与评估 JSON，之后是对话；最后一条必须是用户', () => {
  const turns = buildReplyTurns({
    review: review([
      { role: 'user', text: '我这周在准备考试', at: '' },
      { role: 'mentor', text: '我调整安排', at: '' },
      { role: 'user', text: '上一次回答失败了', at: '' },
      { role: 'user', text: '再问一次', at: '' },
    ]),
    goal: GOAL,
    planSection: '## 申请计划\n目录：计划',
    now: NOW,
  })
  assert.deepEqual(
    turns.map((t) => t.role),
    ['user', 'user', 'assistant', 'user', 'user'],
  )
  const first = turns[0].content as string
  assert.ok(first.includes('下面是你在 12月4日 写的评估，评估范围 11月27日 至 12月4日'))
  assert.ok(first.includes('【写法】\n用中文。'))
  assert.ok(
    first.includes(
      '回答的要求：直接回应用户最新的一条。用户说的事实以用户为准，说明这会改变哪条判断；下一次评估会把它写进已知情况。用户说某件事做不了、不做或先不管时，接受这个前提，可以说明它对目标的影响，不再要求推进。不主动排日程或列任务；用户问怎么安排时再给建议。',
    ),
  )
  assert.ok(
    first.includes(
      '具体项目由用户自己处理，不主动评论或建议项目里的做法；用户问到时再回答。只写回答本身：纯文本，可以分段和编号，不用 Markdown 的标题、表格和加粗。',
    ),
  )
  assert.ok(!first.includes('改后的安排') && !first.includes('AGENTS.md'))
  assert.ok(
    first.includes(
      '调用工具时路径写相对工作区根目录的路径。\n搜索要限定在一个项目或目录里。工具都是只读的：你不能改文件，不要承诺改文件或在之后同步什么，也不要让用户去维护某个文件。读文件是为了弄清做了什么、到了哪个阶段；不根据文件或目录在不在判断进度。\n\n【写法】',
    ),
  )
  assert.ok(first.includes('【目标】\n在目标日期前申请到博士全额奖学金\n目标日期：2027年9月。'))
  assert.ok(first.includes('\n## 申请计划\n目录：计划\n'))
  assert.ok(first.endsWith(`【评估】\n${JSON.stringify(review([]).result)}`))
  assert.throws(
    () => buildReplyTurns({ review: review([]), goal: GOAL, planSection: '', now: NOW }),
    /最后一条应是用户/,
  )
})

test('extractLastJson：取最后一个 JSON 对象；前面的文字和花括号不影响；取不出时报错', () => {
  const text = `我先读一下 {不是 JSON}。\n\n${JSON.stringify({ a: { b: 1 } })}\n\n最后：${JSON.stringify(result)}`
  assert.deepEqual(extractLastJson(text), result)
  assert.deepEqual(extractLastJson('{"x": "含 } 的字符串"}'), { x: '含 } 的字符串' })
  assert.throws(() => extractLastJson('没有 JSON'), /没有可以读取的 JSON/)
  assert.throws(() => extractLastJson('{坏的}'), /没有可以读取的 JSON/)
})

test('parseMentorResult：verdict 为空或状态不对时报错；数组只保留字段齐全的条目并截断；格式之外的字段不保留', () => {
  assert.throws(() => parseMentorResult({ ...result, verdict: ' ' }), /缺少开头的洞察和建议/)
  assert.throws(() => parseMentorResult({ ...result, status: '还行' }), /不是符合进度/)
  assert.throws(() => parseMentorResult([]), /不是 JSON 对象/)
  const r = parseMentorResult({
    ...result,
    issues: [
      ...Array.from({ length: 4 }, (_, i) => ({ problem: `p${i}`, impact: 'i', advice: 'a' })),
      { problem: '缺建议', impact: 'i' },
    ],
    next: [{ task: 'a', deliverable: 'b', hours: 2 }],
    checks: [{ item: 'a', status: '完成', note: '有稿件' }],
    learning: ' 读了两篇 ',
    projects: [{ name: '示例项目', done: '方法', comment: '先写结果' }, { name: '空的' }],
    gaps: Array.from({ length: 8 }, (_, i) => ({
      area: `g${i}`,
      now: 'n',
      needed: 'd',
      next: 'x',
    })),
    known: [
      ...Array.from({ length: 9 }, (_, i) => ({ text: `k${i}`, source: '记录' })),
      { text: '缺来源' },
    ],
    questions: ['一', '', 2, '二', '三', '四'],
  })
  assert.deepEqual(
    r.issues.map((x) => x.problem),
    ['p0', 'p1', 'p2'],
  )
  assert.equal(r.learning, '读了两篇')
  // 模型多给的 projects、下周安排与核对不保留
  for (const key of ['projects', 'next', 'checks']) assert.equal(key in r, false)
  assert.equal(r.gaps.length, 6)
  assert.deepEqual(r.gaps[0], { area: 'g0', now: 'n', needed: 'd' })
  assert.deepEqual(
    r.known.map((x) => x.text),
    ['k0', 'k1', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7'],
  )
  assert.deepEqual(r.questions, ['一', '二', '三'])
})

test('mentorErrorMessage：隐藏功能的错误码、工具不可用、用量上限、取消不提示', () => {
  assert.equal(mentorErrorMessage('cancelled'), null)
  assert.equal(mentorErrorMessage('not_granted')?.hide, true)
  assert.equal(mentorErrorMessage('capability_removed')?.hide, true)
  assert.match(mentorErrorMessage('tools_unavailable')!.message, /更新 Claude 桌面应用/)
  assert.match(mentorErrorMessage('rate_limited', 'usage_limit')!.message, /用量上限/)
  assert.equal(mentorErrorMessage('rate_limited')!.message, '请求太频繁，稍后再试')
  assert.equal(
    mentorErrorMessage('prompt_too_large')!.message,
    '材料或读取的内容超过了一次能读的上限',
  )
  assert.equal(mentorErrorMessage('refused')!.message, 'Claude 拒绝了这次请求')
  assert.equal(mentorErrorMessage('empty_completion')!.message, 'Claude 没有返回内容')
  assert.match(mentorErrorMessage('session_expired')!.message, /重新登录/)
  assert.equal(mentorErrorMessage('upstream_error')!.message, '连接 Claude 失败，可以再试一次')
})
