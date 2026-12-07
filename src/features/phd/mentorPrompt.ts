import { format } from 'date-fns'
import { REVIEW_STATUSES, CHECK_STATUSES } from '@/data/types'
import type { MentorResult, MentorReview } from '@/data/types'
import type { Goal } from '@/platform/settings'

/**
 * 博士申请导师的提示词、模型参数、回复的解析与错误说明。纯函数。
 * 提示词原文见 docs/tasks/2026-12-04_博士申请导师.md 第 5 节。
 */

/** 用户要求 Opus 的最新模型；新的 Opus 发布后改这一个常量。 */
export const MENTOR_MODEL = 'claude-opus-5-5'

/** 整份输入按 UTF-8 计的上限（sample 的上限是 256 KiB，留出工具读取的余地）。 */
export const INPUT_MAX_BYTES = 200_000

const DAY_MS = 24 * 60 * 60 * 1000
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

const md = (d: Date) => format(d, 'M月d日')
const ymd = (d: Date) => format(d, 'yyyy年M月d日')

function deadlineDate(deadline: string): Date {
  const [y, m] = deadline.split('-').map(Number)
  return new Date(y, m - 1, 1)
}

/** 到目标月份第一天还有几周，向下取整；已过时为负数或 0。 */
export function weeksUntil(deadline: string, now: Date): number {
  return Math.floor((deadlineDate(deadline).getTime() - now.getTime()) / (7 * DAY_MS))
}

/** 「还有 N 周」；目标月份第一天已过时为「已到目标日期」。 */
export function goalCountdown(deadline: string, now: Date): string {
  return deadlineDate(deadline).getTime() <= now.getTime()
    ? '已到目标日期'
    : `还有 ${weeksUntil(deadline, now)} 周`
}

/** 「2027年9月」。 */
export function deadlineText(deadline: string): string {
  return format(deadlineDate(deadline), 'yyyy年M月')
}

const ROLE =
  '你是用户的博士生导师，同时指导用户申请博士。你是资深研究者，熟悉博士录取和全额奖学金的评审，意见直接。你负责用户整体的进度：时间投入，时间在各方向之间的分配，申请材料各项的进展，离目标日期还差多少。具体项目由用户自己处理，你不进入项目给建议。'

/** 两个提示词的【工具】一节末尾共用。 */
const TOOL_LIMITS =
  '搜索要限定在一个项目或目录里。工具都是只读的。你不能改文件，也不会在之后同步或更新申请计划，不要这样承诺；申请计划的 AGENTS.md 里让助手改文件的要求不适用于你。需要更新申请计划时，写明改哪个文件、改成什么，由用户改。'

const WRITING =
  '用中文。判断带主体，写「我认为」「我判断」。数字写原始值。不用比喻，不用口语，不用破折号和连字符连接句子，不写开场白和总结，不用「不是……而是……」的句式。'

function goalBlock(goal: Goal, now: Date): string {
  const countdown = goalCountdown(goal.deadline, now)
  const today = `今天是 ${ymd(now)}（${WEEKDAYS[now.getDay()]}）`
  return [
    goal.text,
    `目标日期：${deadlineText(goal.deadline)}。${today}，${
      countdown === '已到目标日期' ? '已到目标日期' : `距离目标日期${countdown}`
    }。`,
  ].join('\n')
}

const OUTPUT_FORMAT =
  '{"status": "符合进度、有风险或偏离", "verdict": "这周最犀利的洞察和建议，两三句", "issues": [{"problem": "现象", "impact": "对目标的影响", "advice": "一个做法：做什么，交付什么，何时完成"}], "next": [{"task": "下周的一个方向或事项", "deliverable": "要达到的里程碑或交付物", "hours": 6}], "checks": [{"item": "上次安排的一项", "status": "完成、部分完成、未做或看不到", "note": "依据或差距，一句"}], "learning": "这 7 天用户本人的能力有没有增长，按能力写，依据是什么，哪些是 AI 做的", "gaps": [{"area": "一作论文", "now": "现在的情况", "needed": "到目标日期需要达到的", "next": "这个月要完成的一步"}], "questions": ["要用户回答的问题，写明答案会改变哪项判断或安排"]}'

const encoder = new TextEncoder()

function assertSize(bytes: number): void {
  if (bytes > INPUT_MAX_BYTES)
    throw new Error(
      `交给 Claude 的输入有 ${bytes} 字节，超过 ${INPUT_MAX_BYTES} 字节的上限，索引各节的上限需要调小`,
    )
}

/** 评估的完整输入（第 5.1 节）。evidence 是 formatEvidence 生成的各节。超过 INPUT_MAX_BYTES 时报错。 */
export function buildReviewInput(i: {
  goal: Goal
  now: Date
  from: Date
  evidence: string
}): string {
  const text = [
    ROLE,
    '',
    '【目标】',
    goalBlock(i.goal, i.now),
    '',
    '【任务】',
    `评估用户 ${md(i.from)} 至 ${md(i.now)} 这 7 天的学习和进度，给出建设性、一针见血的意见，让用户在目标日期前达到目标。只看整体：时间、方向、申请材料和计划的执行。先给出这周最犀利的洞察和建议。`,
    '',
    '判断的方法：',
    '1. 从目标倒推。先确定到目标日期必须具备的条件：最近学位的成绩，一作同行评审论文和研究经历，英语成绩，研究方向和研究计划，推荐人和目标导师的联系。申请计划里写了学校、导师和具体条件的，以它为准。再按剩下的周数判断现在应该到哪一步，这 7 天的工作有没有缩小差距。',
    '2. 只依据下面的材料和你用工具读到的内容。申请计划里关于能读到哪些数据的说法，以这里实际给出的材料为准。读文件是为了确认做了什么、做到哪一步，比如稿件写到哪一节、投稿和录用的状态、日期，不审读内容的质量。材料里没有的写「未确认」，放进问题里问用户。阅读、英语练习、上课这类不留文件的工作看不到时，不按没做处理，问用户。',
    '3. 进度看交付物和阶段：稿件写到哪一步、投稿、录用、考试成绩、研究计划、推荐人。专注时长说明投入，和申请计划里的每周时间预算比较。',
    '4. 每项工作先问它能不能在目标日期前变成录用的一作论文，或者进入简历、写作样本、研究计划、推荐信、英语成绩。不能的，直接说它不进申请材料，并给出它每周应占时间的上限。',
    '5. 区分用户本人的能力和 AI 做出的产出。录取和同等能力看的是用户本人能不能独立读文献、设计研究、分析数据、用英文写作和报告。按这几项能力写这 7 天有没有增长、依据是什么；AI 做完而用户没有掌握的不算增长。练习办法写成每周固定的安排，不针对某个项目的具体内容。',
    '6. 发现偏离直接说：并行项目多而录用为零；方向偏离申请计划写明的研究方向；时间花在不进申请材料的工程或工具上；上次定下的事没有做；申请计划里的当前状态长期没有更新。',
    '7. 逐条核对上次评估的下周安排；对话里改过的安排，以改后的为准。用户在对话里说明的情况以用户为准，包括更早的对话里说过的话。连续两次没做的事，提高严重程度。',
    '8. 每个问题只给一个做法，写清做什么、交付什么、什么时候完成，不列选项。做法只涉及时间分配、优先顺序、里程碑和申请计划。',
    '9. 具体项目由用户自己处理。不评论项目里的研究方法、统计分析、写作内容、系统功能、工具和合作分工，也不给这类建议。提到某个项目时，只写它在整体里的位置：占了多少时间，对应哪项申请材料，阶段有没有推进。',
    '',
    '【工具】',
    '可以列目录、读文件（包括 docx、pptx、xlsx、pdf 里的文字）、搜索文字、看 git 提交和改动、读 Claude Code 会话里用户输入的内容。路径写相对工作区根目录的路径。轮数有限，最后一轮必须给出结果：每一轮把要读的内容一次列全，同时调用多个工具；先读最能说明这 7 天进度的文件。调用工具前后不写说明文字。',
    TOOL_LIMITS,
    '',
    '【写法】',
    WRITING,
    '',
    '【材料】',
    i.evidence,
    '',
    '【输出】',
    '读完需要的内容后，最后一条回复只有一个 JSON 对象，不要其他文字。格式：',
    OUTPUT_FORMAT,
    '要求：status 只用 符合进度、有风险、偏离。verdict 放这周最犀利的洞察和建议：洞察是这 7 天里对目标影响最大、用户自己最不容易看到的一点，带上最关键的一条依据；建议是针对它的一个做法，写清做什么、什么时候完成。不写概括全周的总结，issues 不重复 verdict 说过的内容。checks 的 status 只用 完成、部分完成、未做、看不到；没有上次评估时 checks 为空数组。issues 最多 3 条，按对目标的影响从大到小。next 最多 4 项，写时间怎么分配和要达到的里程碑，不写项目里怎么做；hours 合计不超过当前状态里的每周时间预算，不知道时写 null。gaps 最多 6 项。questions 最多 3 个。每个字段一到三句。',
  ].join('\n')
  assertSize(encoder.encode(text).length)
  return text
}

/**
 * 回复评估时的一组对话（第 3.6 节、第 5.2 节）：第一条是身份、要求、目标、申请计划与这条评估的 JSON，
 * 之后按顺序放对话记录。最后一条必须是用户刚发的。planSection 是索引里「## 申请计划」一节。
 */
export function buildReplyTurns(i: {
  review: MentorReview
  goal: Goal
  planSection: string
  now: Date
}): Claude.sample.SampleMessage[] {
  const { review } = i
  const last = review.thread.at(-1)
  if (!last || last.role !== 'user') throw new Error('对话的最后一条应是用户的回复')
  const end = new Date(review.createdAt)
  const first = [
    ROLE,
    '',
    `下面是你在 ${md(end)} 写的评估，评估范围 ${md(new Date(review.from))} 至 ${md(end)}，以及评估依据的目标和申请计划。用户在回复你。`,
    '',
    '回答的要求：直接回应用户最新的一条。用户纠正的事实以用户为准，并说明这会改变哪条判断或安排。需要核实时用工具读文件。安排有变化时，写出改后的安排。只写回答本身：纯文本，可以分段和编号，不用 Markdown 的标题、表格和加粗。具体项目由用户自己处理，不主动评论或建议项目里的做法；用户问到时再回答。',
    '',
    '【工具】',
    '可以列目录、读文件、搜索文字、看 git 提交和改动、读 Claude Code 会话里用户输入的内容。路径写相对工作区根目录的路径。',
    TOOL_LIMITS,
    '',
    '【写法】',
    WRITING,
    '',
    '【目标】',
    goalBlock(i.goal, i.now),
    '',
    i.planSection,
    '',
    '【评估】',
    JSON.stringify(review.result),
  ].join('\n')
  const turns: Claude.sample.SampleMessage[] = [
    { role: 'user', content: first },
    ...review.thread.map((t) => ({
      role: t.role === 'user' ? ('user' as const) : ('assistant' as const),
      content: t.text,
    })),
  ]
  assertSize(turns.reduce((n, t) => n + encoder.encode(t.content as string).length, 0))
  return turns
}

/**
 * 带工具时回复含各轮的文字，取最后一个 JSON 对象：取最后一个 `}`，
 * 从前往后找第一个能与它组成合法 JSON 的 `{`。取不出时报错。
 */
export function extractLastJson(text: string): unknown {
  const end = text.lastIndexOf('}')
  if (end !== -1) {
    for (let i = text.indexOf('{'); i !== -1 && i < end; i = text.indexOf('{', i + 1)) {
      try {
        return JSON.parse(text.slice(i, end + 1))
      } catch {
        // 这个 { 与最后的 } 组不成 JSON，换下一个
      }
    }
  }
  throw new Error('Claude 的回复里没有可以读取的 JSON')
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const hours = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null

function rows<K extends string>(v: unknown, keys: K[], max: number): Record<K, string>[] {
  return (Array.isArray(v) ? v : [])
    .map((row) => {
      const x = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
      return Object.fromEntries(keys.map((k) => [k, str(x[k])])) as Record<K, string>
    })
    .filter((row) => keys.every((k) => row[k]))
    .slice(0, max)
}

/**
 * 校验模型返回的评估（第 3.5 节）：verdict（开头的洞察和建议）为空或状态不是三种之一时报错；
 * 其余数组只保留字段齐全的条目并按上限截断；核对的状态不在四种之内的条目丢弃；
 * hours 不是有限数时为 null，保留一位小数。
 */
export function parseMentorResult(raw: unknown): MentorResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Claude 返回的不是 JSON 对象')
  const r = raw as Record<string, unknown>
  const verdict = str(r.verdict)
  if (!verdict) throw new Error('Claude 返回的结果缺少开头的洞察和建议')
  const status = str(r.status)
  if (!(REVIEW_STATUSES as readonly string[]).includes(status))
    throw new Error(`Claude 返回的状态「${status}」不是符合进度、有风险、偏离之一`)
  const next = (Array.isArray(r.next) ? r.next : [])
    .map((row) => {
      const x = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
      return { task: str(x.task), deliverable: str(x.deliverable), hours: hours(x.hours) }
    })
    .filter((x) => x.task && x.deliverable)
    .slice(0, 4)
  const checks = rows(r.checks, ['item', 'status', 'note'], Infinity)
    .filter((x) => (CHECK_STATUSES as readonly string[]).includes(x.status))
    .slice(0, 6) as MentorResult['checks']
  return {
    status: status as MentorResult['status'],
    verdict,
    issues: rows(r.issues, ['problem', 'impact', 'advice'], 3),
    next,
    checks,
    learning: str(r.learning),
    gaps: rows(r.gaps, ['area', 'now', 'needed', 'next'], 6),
    questions: (Array.isArray(r.questions) ? r.questions : []).map(str).filter(Boolean).slice(0, 3),
  }
}

export const TOOLS_UNAVAILABLE = '当前的 Claude 应用不能让 Claude 读取文件，请更新 Claude 桌面应用'

/** sample 的错误码对应的说明。hide 表示隐藏导师功能；cancelled 返回 null，不提示。 */
export function mentorErrorMessage(
  code: string,
  reason?: string,
): { message: string; hide: boolean } | null {
  switch (code) {
    case 'cancelled':
      return null
    case 'not_granted':
      return { message: '没有允许本应用使用 Claude', hide: true }
    case 'sampling_disabled':
    case 'not_declared':
    case 'capability_disabled':
    case 'capability_removed':
      return { message: '当前账号在这里不能使用 Claude', hide: true }
    case 'tools_unavailable':
      return { message: TOOLS_UNAVAILABLE, hide: false }
    case 'rate_limited':
      return {
        message:
          reason === 'usage_limit'
            ? '已达到 Claude 套餐的用量上限，稍后再试'
            : '请求太频繁，稍后再试',
        hide: false,
      }
    case 'prompt_too_large':
      return { message: '材料或读取的内容超过了一次能读的上限', hide: false }
    case 'refused':
      return { message: 'Claude 拒绝了这次请求', hide: false }
    case 'empty_completion':
      return { message: 'Claude 没有返回内容', hide: false }
    case 'session_expired':
      return { message: 'Claude 的登录已过期，请在 Claude 桌面应用里重新登录', hide: false }
    default:
      return { message: '连接 Claude 失败，可以再试一次', hide: false }
  }
}
